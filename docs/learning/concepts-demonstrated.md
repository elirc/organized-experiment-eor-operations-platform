# Concepts Demonstrated

## Service layer
Where to look: `src/services/workerService.ts` - `createWorker()` and `changeWorkerStatus()` own business rules instead of the route handler.
Also see: `src/services/contractService.ts` - `changeContractStatus()` shows a workflow with cross-entity prerequisites.
Risk if wrong: Business rules drift into UI code or route handlers and become impossible to reuse or test.

## Repository pattern
Where to look: `src/repositories/prisma/workerRepository.ts` - `list()` and `findById()` own Prisma access and always include `tenantId`.
Also see: `src/repositories/prisma/contractRepository.ts` for the same boundary in a different domain.
Risk if wrong: Query logic gets duplicated and tenant filters are forgotten in one of the copies.

## Zod validation boundary
Where to look: `src/lib/validation/workerSchemas.ts` - `createWorkerInputSchema.parse()` is the first gate for worker creation.
Also see: `src/app/api/workers/route.ts` where the schema is applied before the service runs.
Risk if wrong: Malformed inputs reach the service layer and create bad rows or confusing errors.

## Auth/session flow
Where to look: `src/lib/auth/session.ts` - `verifySessionFromHeaders()` turns request headers into a session object.
Also see: `src/lib/auth/request-context.ts` for tenant selection and override logic.
Risk if wrong: Anonymous or mis-scoped requests can flow into tenant-owned code.

## Role-based access control
Where to look: `src/lib/auth/permissions.ts` - `hasPermission()` maps platform and tenant roles to actions.
Also see: `src/lib/auth/guards.ts` - `assertPermission()` turns that mapping into a thrown error.
Risk if wrong: A viewer may get write access, or a support user may be blocked from legitimate read flows.

## Status and state transitions
Where to look: `src/lib/domain/statusTransition.ts` - `assertTransitionAllowed()` blocks illegal workflow jumps.
Also see: `src/services/onboardingService.ts`, `src/services/contractService.ts`, and `src/services/compensationService.ts` for real transition maps.
Risk if wrong: Workflow histories become logically impossible and downstream approvals lose meaning.

## Audit logging
Where to look: `src/repositories/prisma/auditRepository.ts` - `append()` persists the event after each important write.
Also see: `src/services/workerService.ts` and `src/services/contractService.ts` where the audit event is created in context.
Risk if wrong: You lose the ability to reconstruct who changed what and when.

## Background job design
Where to look: `src/services/jobService.ts` - `runComplianceScan()` starts and finishes a persisted run.
Also see: `src/repositories/prisma/backgroundJobRepository.ts` for the run record lifecycle.
Risk if wrong: The job becomes a black box and repeats side effects on every execution.

## Multi-tenancy
Where to look: `src/lib/auth/request-context.ts` - `buildRequestContext()` resolves the active tenant, and `src/repositories/prisma/workerRepository.ts` - `list()` scopes every query by `tenantId`.
Also see: `prisma/schema.prisma` where every operational model includes `tenantId`.
Risk if wrong: Cross-customer data leaks become possible even if the UI still looks correct.

---

# The same concepts, shown in the code

Each section quotes the real code (copied exactly), says what it teaches, names where the code is weaker than the summary above, and ends with a Goal/Check. *(ran)* means verified with `node --experimental-strip-types --test` against the real modules using in-memory fakes; nothing in the repo was changed.

## 1. Dependency injection through factory functions

`src/services/workerService.ts:26-29`:

```ts
export function createWorkerService(deps: {
  workerRepository: WorkerRepository;
  auditRepository: AuditRepository;
}) {
```

Every service is a closure over its dependencies, and the dependency types are derived from the real factories: `type WorkerRepository = ReturnType<typeof createWorkerRepository>;` (line 16). The production wiring is in one place (`src/server/container.ts:26-84`); tests pass fakes. This is why the scratch suite could run all five services without Prisma: it passed plain objects with only the methods each path calls.

Weaker than it looks: the committed tests cast fakes with `as never` (e.g. `compensationService.test.ts:57-59`), which disables the type check that would tell you a fake is missing a method.

**Goal:** add a dependency to `createDocumentService`. **Check:** you change the `deps` type, the container (`container.ts:63-67`), and nothing in any route file.

## 2. A transition table as data

`src/services/contractService.ts:23-29`:

```ts
const contractTransitions: Record<ContractStatus, readonly ContractStatus[]> = {
  DRAFT: ["PENDING_SIGNATURE", "CANCELLED"],
  PENDING_SIGNATURE: ["ACTIVE", "CANCELLED"],
  ACTIVE: ["ENDED"],
  ENDED: [],
  CANCELLED: []
};
```

`Record<ContractStatus, ...>` forces a row for every status, so adding a status to `contractStatuses` without deciding its exits is a compile error. One shared guard (`statusTransition.ts:10-21`) turns a missing edge into `TransitionError` (422). *(ran)* same-state and unknown-state moves both throw.

Weaker than it looks: the table only guards moves made through its own service. `setStatus` on the worker repository is called from two other services without the worker table (*(ran)*: `TERMINATED -> ACTIVE` through onboarding approval and contract activation).

**Goal:** draw the compensation table. **Check:** `PROPOSED -> APPROVED|REJECTED`, `APPROVED -> SCHEDULED`, `SCHEDULED -> APPLIED` (`compensationService.ts:21-27`).

## 3. Guards that combine state with something else

Two services add a rule on top of the table:

- Time: `if (input.nextStatus === "APPLIED" && new Date(existing.effectiveDate) > new Date())` (`compensationService.ts:107`).
- Another entity: `const eligible = latestOnboarding[0]?.status === "APPROVED" || latestOnboarding[0]?.status === "COMPLETED";` (`contractService.ts:118`).

Both are re-expressed from the committed tests and *(ran)*: applying a change dated tomorrow rejects; activating with no onboarding rejects.

Weaker than it looks: the clock is read directly (`new Date()`), so testing "applies exactly at the effective date" requires faking global time; injecting a `now()` dependency would make that trivial.

**Goal:** find the guard that uses only the newest related row. **Check:** the contract gate (`latestOnboarding[0]`), and the scan's `contracts[0]` (`jobService.ts:53`).

## 4. Request context as a value

`src/lib/auth/types.ts:28-31`:

```ts
export type RequestContext = {
  session: SessionUser;
  tenantScope: TenantScope | null;
};
```

Services take `context` first and call `requireTenantContext(context)` to get a non-null scope (`guards.ts:12-17`). The tenant is never read from the body for scoping; bodies that carry `tenantId` are compared and stripped (`const { tenantId: _tenantId, ...workerData } = input;`, `workerService.ts:86`).

Weaker than it looks: the update path does not strip it (`workerService.ts:133` strips only `workerId`). *(ran)* `tenantId` in an update reaches Prisma.

**Goal:** list every service method that strips `tenantId`. **Check:** the five `create*` methods with a body `tenantId` (worker, onboarding, contract, compensation, document) plus `createComplianceTask` and `createCountryRule`; none of the update/transition methods receive one except `updateWorker`, which should.

## 5. Union of platform and tenant roles

`hasPermission` (`permissions.ts:87-103`) returns true if **either** role grants the permission. *(ran)* a `PLATFORM_ADMIN` with no membership can run the scan; `SUPPORT` holds only reads.

Weaker than it looks: the platform role is a request header (`session.ts:43`), so the union is only as strong as whatever sets that header.

**Goal:** give `SUPPORT` audit visibility without write access. **Check:** it already has `audit:read` (line 38), but no route serves audit events, so the permission currently grants nothing.

## 6. Audit events as part of every write

Each mutating service method ends with `deps.auditRepository.append({...})` carrying `actorType`, `actorUserId`, `actorLabel`, `action`, `entityType`, `entityId`, `metadata`. There are 15 distinct `action` strings across the services, including the job's `job.compliance_scan.completed` (counted with `grep -rh 'action: "' src/services | sort -u`).

Weaker than it looks: the append is a separate statement after the business write (no transaction), the actor id must be a real `User` row (FK, `schema.prisma:290`), and `updateWorker` logs the entire input as metadata (`workerService.ts:146`), which copies personal data into the audit table.

**Goal:** make one write and its audit event atomic. **Check:** both run inside `db.$transaction(async (tx) => ...)` with repositories created from `tx`; `createAppContainer(db)` already accepts the client.

## 7. Persisted job runs

`backgroundJobRepository.startRun`/`finishRun` (`backgroundJobRepository.ts:12-33`) record a run before and after the scan, so an operator can see what ran.

Weaker than it looks: no failure path (*(ran)*: a thrown error leaves `RUNNING`), `finishRun` overwrites `summary`, and dedupe ignores non-`OPEN` tasks (*(ran)*: blocked tasks are recreated).

**Goal:** make a re-run safe. **Check:** after your change, three consecutive scans with the follow-up tasks moved to `BLOCKED` between runs create 2, 0, 0.

## 8. React Query keys scoped by tenant

`src/hooks/useWorkers.ts:17-20`:

```ts
  return useQuery({
    queryKey: ["workers", headers["x-tenant-id"], query],
    queryFn: () => requestJson<{ data: unknown[] }>(`/api/workers${search ? `?${search}` : ""}`, { headers })
  });
```

Including the tenant in every key means switching tenants can never show another tenant's cached rows. Mutations invalidate by prefix (`["workers", tenant]`), which also clears every filtered variant.

Weaker than it looks: cross-entity effects are not invalidated. Activating a contract changes the worker, but `useContractStatusMutation` invalidates only contracts and dashboard (`useContracts.ts:41-44`).

**Goal:** fix the stale worker after contract activation. **Check:** also invalidate `["worker", tenant]` and `["workers", tenant]` in that mutation. Not run (needs React).
