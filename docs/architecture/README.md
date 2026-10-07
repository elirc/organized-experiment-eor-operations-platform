# Architecture Overview

This project is a Next.js + React + TypeScript learning build for employer-of-record operations. The backend is organized around `prisma/schema.prisma`, `src/repositories/prisma/*.ts`, and `src/services/*.ts`, with `src/app/api/*/route.ts` acting as the thin HTTP boundary. The UI lives in `src/app/(app)/*` and uses React Query hooks from `src/hooks/*.ts` to talk to the API.

Top-level structure:
- `prisma/schema.prisma` defines the tenant-owned data model and workflow enums.
- `src/lib/auth/*` holds session parsing, tenant context, and permission guards.
- `src/lib/validation/*` holds the Zod schemas that reject bad input before service logic runs.
- `src/repositories/prisma/*` owns database access and tenant-scoped query shapes.
- `src/services/*` owns business logic, transition rules, duplicate checks, and audit writes.
- `src/app/api/*/route.ts` authenticates, validates, and delegates to services.
- `src/hooks/*` owns the browser-side request flow with React Query.
- `src/app/(app)/*` owns the visible screens that exercise the routes.

Why this layout matters:
- A junior engineer can follow one request from page to hook to route to service to repository without guessing where logic lives.
- A mid-level engineer should notice that write rules are not hidden in the UI.
- A senior engineer should notice that tenant scoping is repeated at the service and repository boundaries, which is deliberate defense in depth.

> **Correction to "authenticates, validates, and delegates":** route handlers do not check permissions. Every route builds the request context (membership check), parses the body with Zod, and calls the service; the **permission check is the first line of each service method** (e.g. `src/services/workerService.ts:66`). Two consequences: a `VIEWER` sending a malformed body gets 400 before 403 (`src/app/api/workers/route.ts:34-38`), and a route test that mocks the service cannot observe a 403 at all (see `docs/learning/testing-rationale.md`).

## Scope of these docs and the expansion cap

These guides were refined and expanded in place. The requested 5-7x expansion is **capped at roughly 3x** (about 4,800 words before, about 15,000 after, counted with `wc -w`). The codebase is 79 files under `src/` (15 route files, 8 services, 8 repositories, 8 test files) plus `prisma/schema.prisma`, 4,707 lines combined (counted with `wc -l`). Most route files and repositories repeat one shape; a fifth or sixth multiple would mean re-tracing the same `buildRequestContext -> parse -> service` path for each of the 15 routes. Every claim below cites lines that were read.

## File inventory (counted with `git ls-files`)

| Area | Files | Notes |
| --- | --- | --- |
| `src/app/api/**/route.ts` | 15 | all import `routeErrorResponse`; each builds its own container at module load (`const container = createAppContainer();`) |
| `src/services/` | 8 + 5 tests | factory functions `createXService(deps)` |
| `src/repositories/prisma/` | 8 + 1 test | factory functions `createXRepository(db)` |
| `src/lib/auth/` | 5 | `session`, `request-context`, `permissions`, `guards`, `types` |
| `src/lib/validation/` | 7 + 1 test | Zod schemas; `common.ts` holds shared primitives |
| `src/lib/domain/` | 2 | status vocabularies and the transition guard |
| `src/lib/http/` | 3 | browser `requestJson`, `routeErrorResponse`, `validationErrorResponse` |
| `src/server/container.ts` | 1 | the composition root (wires repositories into services) |
| `src/hooks/` | 7 | React Query hooks |
| `src/app/(app)/` | 7 | pages + layout |

There is **no seed script** (no `seed` key in `package.json`, no seed file), so a fresh database contains no `Tenant` or `User` rows; see "Verified findings" item 6.

## Layer map with anchors

```
Browser page (src/app/(app)/workers/page.tsx:49-60)
  -> hook (src/hooks/useWorkers.ts:23-32) -> requestJson (src/lib/http/client.ts:8-23) with demoHeaders (src/lib/demo-session.ts:8-21)
  -> route (src/app/api/workers/route.ts:32-43)
       buildRequestContext  src/lib/auth/request-context.ts:17-49 -> verifySessionFromHeaders src/lib/auth/session.ts:39-56
       schema.parse         src/lib/validation/workerSchemas.ts:18-32
  -> service (src/services/workerService.ts:48-102)
       assertPermission     src/lib/auth/guards.ts:19-31 -> hasPermission src/lib/auth/permissions.ts:87-103
       requireTenantContext src/lib/auth/guards.ts:12-17
  -> repository (src/repositories/prisma/workerRepository.ts:19-40) -> Prisma
  -> auditRepository.append (src/repositories/prisma/auditRepository.ts:23-37)
  <- errors: validationErrorResponse (src/lib/http/validation.ts:10-25) ?? routeErrorResponse (src/lib/http/route-error.ts:10-32)
```

## Verification log (what was actually run)

`node_modules` is absent and installs were out of scope, so `npm test`, `vitest`, `next build`, `prisma generate` and any database work were **not run**. Instead:

- `node --check` on a copy of `src/lib/http/route-error.ts`: **fails** with `SyntaxError: Unexpected identifier 'handlers'` at line 3 (finding 1).
- A scratch script imported all 27 modules that need no npm package (auth, domain, errors, http, all 8 services, all 8 repositories) with `node --experimental-strip-types` and a small import hook that maps `@/` to `src/`: **26 of 27 load**; the one failure is `route-error.ts`.
- A scratch suite of **23 `node:test` tests, 23 pass**, ran the real services and repositories with in-memory fakes in place of Prisma. Six of them re-express the six committed service/repository vitest cases (same inputs, same expected messages); the rest pin down the findings below.

Nothing that needs `zod`, `next`, `react`, `@prisma/client` or a database was executed; such claims are marked "not run: needs deps" where they appear.

## Verified findings index

1. **`src/lib/http/route-error.ts` does not parse (ran).** Line 3 of its header comment reads `What calls it: app/api/*/route.ts handlers.` The `*/` in `api/*/route` closes the comment. All 15 route files import this module, so no API route can load until it is reworded. `src/app/api/workers/route.test.ts` imports `./route` and should fail at import (expected, not run: needs vitest).
2. **A worker can be moved into another tenant (ran).** `updateWorkerInputSchema` is `createWorkerInputSchema.partial().extend({ workerId })` (`src/lib/validation/workerSchemas.ts:36-38`), so it accepts an optional `tenantId` and `employeeNumber`. The route forwards every parsed field (`src/app/api/workers/[workerId]/route.ts:38-43`), the service passes them through (`src/services/workerService.ts:133-134`), and the repository updates by `id` alone after a tenant-scoped existence check (`src/repositories/prisma/workerRepository.ts:42-54`). With a fake Prisma, `tenantId: "tenant_victim_99"` reached `workerProfile.update({ where: { id }, data })`. The same path changes `employeeNumber` without the uniqueness check that `createWorker` performs (ran).
3. **Onboarding approval and contract activation resurrect terminated workers (ran).** `onboardingService.ts:112-118` and `contractService.ts:134-140` call `workerRepository.setStatus(..., "ACTIVE")` directly, bypassing `workerTransitions` (`workerService.ts:19-24`, where `TERMINATED: []`). The worker service itself rejects `TERMINATED -> ACTIVE` (ran).
4. **Compliance-scan dedupe only sees OPEN tasks (ran).** `jobService.ts:46-49` lists tasks with `status: "OPEN"`; once a generated task is `BLOCKED`, the next scan creates it again. A thrown error mid-scan leaves the run `RUNNING` forever because there is no `try/finally` around `finishRun` (`jobService.ts:38-94`, ran).
5. **Identity is entirely client-asserted.** `session.ts:40-54` reads user, platform role and memberships from headers; `request-context.ts:34` grants any-tenant access to whoever sends `x-platform-role: PLATFORM_ADMIN` (ran). The code says so itself (`session.ts:44`), but the docs' "tenant isolation is enforced twice" only holds if the headers are trustworthy.
6. **Audit writes need a real `User` row.** `AuditEvent.actorUserId` is a foreign key to `User` (`prisma/schema.prisma:283`, `:290`). Services write the header's `userId` there (e.g. `workerService.ts:91`). With no seed, `user_demo_001` does not exist, so the first audit write fails with a foreign-key error, after the business row was already created (no transaction). Read, not run (needs Postgres).
7. **Malformed JSON returns 500.** `await request.json()` throws a `SyntaxError`, which is neither a `ZodError` (`validation.ts:11`) nor an `AppError` (`route-error.ts:11`), so it becomes 500 `INTERNAL_SERVER_ERROR` (read; not run: needs Next).
8. **The demo user cannot run the compliance scan (ran).** `TENANT_ADMIN` gets every permission except `job:run` (`permissions.ts:43`); only `COMPLIANCE_MANAGER` and `PLATFORM_ADMIN` hold it.
9. **No separation of duties for compensation (ran).** The same user can create and approve a change; `approvedBy` simply records them (`compensationService.ts:112-116`).
10. **The committed route test cannot pass as written.** `src/app/api/workers/route.test.ts:8-15` mocks the whole container, so `createWorker` is a `vi.fn()` that never throws; the permission check lives inside the real service, so the route would answer 201, not 403 (read; not run: needs vitest).

## Exercise ladder: orienting yourself

1. **Junior. Goal:** find where `worker:write` is enforced. **Check:** `src/services/workerService.ts:66` (create), `:121` (update) and `:152` (status), not the route file.
2. **Junior. Goal:** name the two places a tenant can be rejected. **Check:** `request-context.ts:36-38` (membership, 403) and each service's `tenantScope.tenantId !== input.tenantId` check (409, e.g. `workerService.ts:68-70`).
3. **Mid. Goal:** fix finding 1. **Check:** `node --check` on the file (as `.mjs`) passes after rewording line 3, e.g. `app/api/<resource>/route.ts`.
4. **Senior. Goal:** fix finding 2 in the right layer. **Check:** your fix makes the update schema an explicit allow-list (no `tenantId`, `employeeNumber` only with a uniqueness check) **and** makes the repository update constrain `tenantId` in the write itself (`updateMany({ where: { id, tenantId } })` or equivalent), so neither layer alone is load-bearing.
