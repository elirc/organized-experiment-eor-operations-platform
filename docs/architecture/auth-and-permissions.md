# Auth and Permissions

Session parsing starts in `src/lib/auth/session.ts` in `verifySessionFromHeaders()`. That function reads the demo headers, converts the membership JSON into a typed session object, and throws `UnauthorizedError` if identity data is missing or malformed.

Tenant selection is resolved in `src/lib/auth/request-context.ts` in `buildRequestContext()`. When a route says `requireTenant: true`, the function requires `x-tenant-id`, matches it against the active memberships, and only allows platform overrides for `PLATFORM_ADMIN` or `SUPPORT`.

Role checks are centralized in `src/lib/auth/permissions.ts` and `src/lib/auth/guards.ts`. `hasPermission()` maps `PlatformRole` and `TenantRole` to the action list, while `assertPermission()` throws `ForbiddenError` before the request reaches business logic. `requireTenantContext()` makes tenant scope a first-class value, not an optional afterthought.

Examples from the route layer:
- `src/app/api/workers/route.ts` calls `buildRequestContext()` and then `workerService.listWorkers()` or `workerService.createWorker()`.
- `src/app/api/contracts/[contractId]/route.ts` uses the same context flow before `contractService.changeContractStatus()`.
- `src/app/api/jobs/compliance-scan/route.ts` still requires tenant context even though it is a background-style workflow.

Tenant isolation is enforced twice:
- Repository methods in `src/repositories/prisma/workerRepository.ts`, `src/repositories/prisma/contractRepository.ts`, `src/repositories/prisma/complianceRepository.ts`, and the other Prisma repositories always include `tenantId` in their `where` clauses.
- Services in `src/services/workerService.ts`, `src/services/contractService.ts`, `src/services/complianceService.ts`, and related files call `requireTenantContext()` before they ask the repository to read or write.

What would need to change to add a second isolation layer:
- The session would need a real auth provider instead of demo headers.
- `buildRequestContext()` would need to read tenant membership from the auth provider and possibly an active-tenant session claim.
- Every tenant-owned Prisma query would still need the `tenantId` filter, so the repository contract would stay the same.

Senior concern:
- `src/lib/auth/request-context.ts` is the last place to stop a tenant mismatch before the repository layer sees it. If this file drifts, the rest of the code can become technically “correct” and still unsafe.

> **Correction to "enforced twice":** reads are filtered twice, but one write path is not. `workerRepository.update` (`src/repositories/prisma/workerRepository.ts:42-54`) checks `{ id, tenantId }` with `findFirst`, then writes with `where: { id: workerId }` and whatever `data` it was given; the worker PATCH route can put `tenantId` into that `data`. See "Gap 1" below. The other repositories' `updateStatus` methods have the same check-then-update-by-id shape but only receive fields chosen by their services, so they are not exploitable today.

---

## The headers, field by field

`verifySessionFromHeaders` (`src/lib/auth/session.ts:39-56`) requires four headers and parses a fifth:

| Header | Required | Validation | Line |
| --- | --- | --- | --- |
| `x-user-id` | yes | non-empty | 40, 45 |
| `x-user-email` | yes | non-empty (not checked as an email) | 41, 45 |
| `x-user-name` | yes | non-empty | 42, 45 |
| `x-platform-role` | yes | must be in `platformRoles` (`PLATFORM_ADMIN`, `SUPPORT`, `NONE`) | 43, 45 |
| `x-tenant-memberships` | no | JSON array; each `tenantRole` must be in `tenantRoles`; `isActive` defaults to `true` | 16-37, 54 |
| `x-tenant-id` | when `requireTenant` | must match an active membership unless platform override | `request-context.ts:22-38` |

The demo identity every page sends (`src/lib/demo-session.ts:8-21`) is `user_demo_001`, platform role `NONE`, one active membership in `tenant_demo_001` as `TENANT_ADMIN`.

### A parsing subtlety (ran)

```ts
    return parsed.map((membership) => {
      if (!tenantRoles.includes(membership.tenantRole)) {
        throw new UnauthorizedError("Invalid tenant role in session header");
      }
```

This `throw` happens inside the `try` that starts at `session.ts:18`, so the `catch` at line 34 replaces it with `"Invalid tenant membership session header"`. The specific message is unreachable. Verified: a membership with `tenantRole: "GOD"` yields status 401 with the generic message.

## How the active tenant is chosen

`src/lib/auth/request-context.ts:32-48`:

```ts
  // ⚠️ SENIOR NOTE: Platform overrides are intentionally limited to support/admin roles; widening this branch would be a tenant-leak risk.
  const membership = session.tenantMemberships.find((item) => item.tenantId === requestedTenantId && item.isActive);
  const platformOverride = session.platformRole === "PLATFORM_ADMIN" || session.platformRole === "SUPPORT";

  if (!membership && !platformOverride) {
    throw new ForbiddenError("You are not a member of the requested tenant");
  }
```

Outcomes (all ran against the real function):

| Caller | Result |
| --- | --- |
| member, active | `tenantScope = { tenantId, tenantRole, isPlatformOverride: false }` |
| member, `isActive: false` | 403 "You are not a member of the requested tenant" |
| not a member, platform `NONE` | 403 |
| no `x-tenant-id` | 401 "Missing tenant selection" |
| platform `PLATFORM_ADMIN` or `SUPPORT`, not a member | `tenantRole: null`, `isPlatformOverride: true`; permissions then come only from the platform role |

`isPlatformOverride` is computed but never read by any service (search for `isPlatformOverride` in `src/services`: no matches), so support access is not flagged in audit events.

## The permission model

Two tables in `src/lib/auth/permissions.ts`: platform roles (lines 36-40) and tenant roles (lines 42-85). `hasPermission` (lines 87-103) checks the platform table first, then the tenant table:

```ts
  const platformPermissions = platformRolePermissions[params.platformRole];
  if (platformPermissions.includes(params.permission)) {
    return true;
  }

  if (!params.tenantRole) {
    return false;
  }

  return tenantRolePermissions[params.tenantRole].includes(params.permission);
```

So effective permissions are the **union** of the two roles.

Tenant-role matrix (Y = allowed), transcribed from lines 43-84:

| Permission | TENANT_ADMIN | HR_ADMIN | PAYROLL_MANAGER | COMPLIANCE_MANAGER | VIEWER |
| --- | --- | --- | --- | --- | --- |
| `worker:read` | Y | Y | Y | Y | Y |
| `worker:write` | Y | Y | | | |
| `onboarding:read` | Y | Y | | Y | Y |
| `onboarding:write` | Y | Y | | | |
| `onboarding:approve` | Y | Y | | | |
| `contract:read` | Y | Y | Y | | Y |
| `contract:write` | Y | Y | Y | | |
| `contract:activate` | Y | Y | Y | | |
| `compensation:read` | Y | Y | Y | | Y |
| `compensation:write` | Y | Y | Y | | |
| `compensation:approve` | Y | Y | Y | | |
| `compliance:read` | Y | | | Y | Y |
| `compliance:write` | Y | | | Y | |
| `compliance:resolve` | Y | | | Y | |
| `document:read` | Y | Y | Y | Y | Y |
| `document:write` | Y | Y | | | |
| `rule:read` | Y | | | Y | |
| `rule:write` | Y | | | Y | |
| `audit:read` | Y | | | Y | Y |
| `dashboard:read` | Y | Y | Y | Y | Y |
| `job:run` | | | | Y | |

Platform roles: `PLATFORM_ADMIN` has all 21; `SUPPORT` has `worker:read`, `contract:read`, `compliance:read`, `document:read`, `audit:read`, `dashboard:read`; `NONE` has none.

Verified (ran): `TENANT_ADMIN` lacks exactly one permission, `job:run`; among tenant roles only `COMPLIANCE_MANAGER` has `job:run`; `VIEWER` and `SUPPORT` hold no non-`:read` permission. `rule:read` is not in `VIEWER` or `SUPPORT`. `audit:read` is granted widely but **no route reads audit events** (`auditRepository.listByEntity` has no caller).

## Where each check sits in a request

| Check | File | Typical line | Status on failure |
| --- | --- | --- | --- |
| identity headers present | `session.ts` | 45 | 401 |
| tenant selected and allowed | `request-context.ts` | 28, 36 | 401 / 403 |
| body shape | route file, `schema.parse` | e.g. `workers/route.ts:37` | 400 (`VALIDATION_FAILED` with `issues`) |
| permission | service, first line | e.g. `workerService.ts:66` | 403 "Missing permission: ..." |
| body `tenantId` equals selected tenant | service | e.g. `workerService.ts:68-70` | 409 "Tenant mismatch" |
| record exists in tenant | repository `findFirst({ where: { id, tenantId } })` | e.g. `workerRepository.ts:56-63` | 404 |
| transition allowed | `statusTransition.ts` | 16-20 | 422 `INVALID_TRANSITION` |

Two design notes: validation precedes permission, and a tenant mismatch in the body is reported as 409 `CONFLICT` (ran for compensation), where 403 or 400 would describe it better.

## Verified authorization gaps

### Gap 1: cross-tenant worker move (ran with a fake Prisma)

`updateWorkerInputSchema` (`src/lib/validation/workerSchemas.ts:36-38`):

```ts
export const updateWorkerInputSchema = createWorkerInputSchema.partial().extend({
  workerId: z.string().trim().min(8)
});
```

`.partial()` keeps `tenantId` (and `employeeNumber`) as optional fields. The route spreads the parsed result into the service call (`[workerId]/route.ts:38-43`); `updateWorker` strips only `workerId` (`workerService.ts:133`) and passes the rest to `workerRepository.update`, which writes `data` as-is with `where: { id: workerId }`. In the scratch run, `tenantId: "tenant_victim_99"` arrived in the Prisma `update` call and the stored row's `tenantId` changed. The audit event records the whole input (`metadata: input`, `workerService.ts:146`), so the move is at least logged. Requires `worker:write` (`TENANT_ADMIN` or `HR_ADMIN`). Whether Postgres accepts it depends only on the target tenant id existing (FK at `schema.prisma:144`). The schema parse itself was not run (needs zod); the claim that `.partial()` keeps `tenantId` follows from Zod's documented semantics.

### Gap 2: header-asserted platform role (ran)

Any request with `x-platform-role: PLATFORM_ADMIN` and any `x-tenant-id` gets a tenant scope with every permission. This is acknowledged in code (`session.ts:44`) and is the boundary to replace first when real auth arrives.

### Gap 3: approvals without separation of duties (ran)

`compensation:approve` (`compensationService.ts:93`) and `onboarding:approve` (`onboardingService.ts:87`) are checked, but nothing compares the approver with whoever created the record. `PAYROLL_MANAGER` and `HR_ADMIN` hold both write and approve. The scratch test created and approved a change as the same user; `approvedBy` equals the creator.

### Gap 4: approve vs. reject asymmetry

Only the transition *to* `APPROVED` needs the approve permission; `REJECTED`, `SCHEDULED`, `APPLIED` need only `compensation:write` (`compensationService.ts:93`). Likewise onboarding (`onboardingService.ts:87`). Today every role with write also has approve, so this changes nothing in practice; it matters as soon as a "proposer-only" role is added.

### Gap 5: unused admin guard

`assertPlatformOrTenantAdmin` (`guards.ts:33-40`) has no caller.

## Debugging scenarios

| Symptom | Where to look | Cause |
| --- | --- | --- |
| Every API call fails to load/compile | `src/lib/http/route-error.ts:3` | `*/` inside `app/api/*/route.ts` ends the comment |
| 401 "Missing session headers" from a custom client | `session.ts:45` | one of the four headers missing, or `x-platform-role` not one of the three values |
| 401 "Invalid tenant membership session header" although the JSON looks fine | `session.ts:24-35` | a `tenantRole` value outside the five roles (the more specific message is swallowed) |
| 403 "You are not a member of the requested tenant" | `request-context.ts:33-38` | `x-tenant-id` not in memberships, or membership `isActive: false` |
| 403 "Missing permission: job:run" for the demo admin | `permissions.ts:43` | `TENANT_ADMIN` deliberately excludes `job:run` |
| 409 "Tenant mismatch" on a create | the service's first `if` | body `tenantId` differs from `x-tenant-id` |
| 400 instead of 403 for a viewer | route `schema.parse` before service | validation runs before the permission check |

## Exercise ladder

1. **Junior. Goal:** list the permissions of `PAYROLL_MANAGER`. **Check:** 9 entries (`permissions.ts:60-70`): worker read; contract read/write/activate; compensation read/write/approve; document read; dashboard read.
2. **Junior. Goal:** predict what a `SUPPORT` user without membership gets from `GET /api/compensation`. **Check:** 403, because `compensation:read` is not in the `SUPPORT` list (`permissions.ts:38`) and `tenantRole` is `null`.
3. **Mid. Goal:** make the specific membership error reachable. **Check:** validate roles after the `try/catch` (or rethrow `UnauthorizedError` unchanged in the `catch`); the scratch test for `"GOD"` would then see "Invalid tenant role in session header".
4. **Mid. Goal:** close Gap 1 at the schema. **Check:** build the update schema from an explicit `pick`/`omit` that excludes `tenantId`; a PATCH body with `tenantId` is then stripped by Zod's default object behavior (not run: needs zod).
5. **Senior. Goal:** close Gap 1 at the repository too. **Check:** the write uses `updateMany({ where: { id, tenantId }, data })` and the `data` type no longer accepts `tenantId`; the scratch "cross-tenant move" test then fails, as it should.
6. **Senior. Goal:** add separation of duties for compensation. **Check:** store the proposer (`CompensationChange` has `approvedBy` but no `proposedBy`, `schema.prisma:199-219`), and reject `APPROVED` when `context.session.userId` equals it.
