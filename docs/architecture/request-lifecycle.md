# Request Lifecycle

> **Read this first.** As committed, none of these requests can run: every route imports `src/lib/http/route-error.ts`, whose header comment (line 3, `app/api/*/route.ts`) contains `*/` and ends the comment early. `node --check` on the file reports `SyntaxError: Unexpected identifier 'handlers'`. The traces describe the code as written; service and repository steps were exercised with fakes (see `docs/architecture/README.md`, "Verification log").

Request: Create a worker profile
1. `src/app/api/workers/route.ts:32-43` — `POST()` calls `buildRequestContext()` first (line 34), then reads the request body (line 35), validates with `createWorkerInputSchema.parse()` (line 37), and delegates to `container.workerService.createWorker()` (line 38). (The earlier wording put "reads the body" before the context; the code does it after.)
2. `src/lib/auth/request-context.ts` — `buildRequestContext()` verifies the demo headers, resolves the active tenant, and rejects requests without tenant scope.
3. `src/lib/validation/workerSchemas.ts` — `createWorkerInputSchema` rejects malformed worker payloads before business logic sees them.
4. `src/services/workerService.ts` — `createWorker()` checks `worker:write`, enforces tenant match, rejects duplicate email or employee number, and appends an audit event.
5. `src/repositories/prisma/workerRepository.ts` — `create()` writes the worker row using the tenant-scoped Prisma client payload.
6. `src/repositories/prisma/auditRepository.ts` — `append()` records the creation event for the tenant timeline.
7. Returns `201` with `{ data: worker }`.

Request: Activate a contract after onboarding is approved
1. `src/app/api/contracts/[contractId]/route.ts` — `PATCH()` parses `contractLifecycleSchema` and calls `container.contractService.changeContractStatus()`.
2. `src/lib/auth/request-context.ts` — `buildRequestContext()` resolves the active tenant and membership.
3. `src/lib/validation/contractSchemas.ts` — `contractLifecycleSchema` ensures the status payload is one of the known contract states.
4. `src/services/contractService.ts` — `changeContractStatus()` checks `contract:activate`, asserts the transition is legal, and verifies onboarding approval before activation.
5. `src/repositories/prisma/onboardingRepository.ts` — `findByWorkerId()` loads the most recent onboarding case for the worker inside the tenant boundary.
6. `src/repositories/prisma/contractRepository.ts` — `updateStatus()` persists the new contract state.
7. `src/repositories/prisma/workerRepository.ts` — `setStatus()` marks the worker active when the contract becomes active.
8. Returns `200` with `{ data: contract }`.

Request: Trigger the compliance scan job
1. `src/app/api/jobs/compliance-scan/route.ts` — `POST()` builds tenant context and calls `container.jobService.runComplianceScan()`.
2. `src/lib/auth/request-context.ts` — `buildRequestContext()` requires tenant membership even for the job route.
3. `src/services/jobService.ts` — `runComplianceScan()` starts a background run record, scans active workers, and creates missing compliance tasks.
4. `src/repositories/prisma/workerRepository.ts` — `list()` returns only active workers in the tenant.
5. `src/repositories/prisma/onboardingRepository.ts` — `findByWorkerId()` checks onboarding status for each worker.
6. `src/repositories/prisma/contractRepository.ts` — `listByWorkerId()` checks whether the worker already has an active contract.
7. `src/repositories/prisma/complianceRepository.ts` — `createTask()` persists the missing follow-up task. (Correction: `finishRun()` belongs to `src/repositories/prisma/backgroundJobRepository.ts:24-33`, not the compliance repository, and it runs *after* the audit append below.)
8. `src/repositories/prisma/auditRepository.ts` — `append()` records the job completion event (`jobService.ts:78-89`), then `backgroundJobRepository.finishRun(run.id, "SUCCEEDED", ...)` closes the run (`jobService.ts:91-94`).
9. Returns `202` with `{ data: { scannedWorkers, createdTasks } }`.

Note on step 1: the demo session is `TENANT_ADMIN`, which lacks `job:run` (`permissions.ts:43`), so this request returns 403 "Missing permission: job:run" unless the caller is a `COMPLIANCE_MANAGER` or `PLATFORM_ADMIN` (ran against the real service). No page in `src/app/(app)` calls this route.

Request: Viewer tries to create a worker and gets rejected
1. `src/app/api/workers/route.ts` — `POST()` builds tenant context and forwards the body to `workerService.createWorker()`.
2. `src/lib/auth/request-context.ts` — `buildRequestContext()` accepts the tenant because the user is a tenant member.
3. `src/services/workerService.ts` — `createWorker()` calls `assertPermission(context, "worker:write")`.
4. `src/lib/auth/guards.ts` — `assertPermission()` delegates to `hasPermission()` and throws `ForbiddenError` for the `VIEWER` role.
5. `src/lib/http/route-error.ts` — `routeErrorResponse()` converts the error into the JSON error shape.
6. Returns `403` with `{ error: { code: "FORBIDDEN", message: "Missing permission: worker:write" } }`.

Note: between steps 2 and 3 the route parses the body (`workers/route.ts:37`). If the viewer's body were malformed, the response would be 400 `VALIDATION_FAILED`, and the permission check would never run.

---

## The route template, line by line

Every mutating route has the same skeleton. `src/app/api/compensation/route.ts:28-39`:

```ts
export async function POST(request: Request) {
  try {
    const context = buildRequestContext(request.headers, { requireTenant: true });
    const body = await request.json();
    // ⚠️ SENIOR NOTE: Compensation creation is validated here so the service can focus on approval and timing rules.
    const input = createCompensationChangeSchema.parse(body);
    const change = await container.compensationService.createCompensationChange(context, input);
    return Response.json({ data: change }, { status: 201 });
  } catch (error) {
    return validationErrorResponse(error) ?? routeErrorResponse(error);
  }
}
```

| Step | What can fail | Response |
| --- | --- | --- |
| `buildRequestContext` | headers missing/invalid, tenant not allowed | 401 / 403 `{ error: { code, message } }` |
| `request.json()` | body is not JSON | **500** `INTERNAL_SERVER_ERROR` "Something went wrong": a `SyntaxError` is neither a `ZodError` nor an `AppError` (`validation.ts:11`, `route-error.ts:11`) |
| `schema.parse` | shape invalid | 400 `{ error: { code: "VALIDATION_FAILED", message: "Request validation failed", issues } }` |
| service | permission, tenant mismatch, not found, transition, business rule | 403 / 409 / 404 / 422 / 400 |
| Prisma | FK, unique, connection | 500 (Prisma errors are not `AppError`s) |

Success status codes differ by route: creates return 201, the job returns 202, reads and PATCHes return 200 (the default of `Response.json`).

Two different 400 bodies share the code `VALIDATION_FAILED`: Zod failures (with `issues`, `validation.ts:14-18`) and `ValidationAppError` from services (no `issues`, `errors.ts:44-48`). A client that branches on `code` alone cannot tell "your JSON is wrong" from "your request breaks a rule".

### Dynamic params

Routes read `params` synchronously, e.g. `export async function PATCH(request: Request, { params }: { params: { compensationChangeId: string } })` (`compensation/[compensationChangeId]/route.ts:16`). That is the correct signature for `next@^14.2.5` (`package.json`); a move to Next 15+ would require awaiting `params`.

### One container per route module

Each route file runs `const container = createAppContainer();` at module load (e.g. `workers/route.ts:14`), so the 15 route modules build 15 sets of service objects. They all share the same `PrismaClient` because `src/lib/db/prisma.ts:12-22` caches it on `globalThis` outside production. In production the cache line is skipped, but each module still imports the same `prisma` export, so there is one client per server process either way.

## More request traces

### Request: Approve onboarding (state change with a side effect)

1. `src/app/api/onboarding/[onboardingCaseId]/route.ts:16-30` — `PATCH()` builds context, parses `{ onboardingCaseId, nextStatus, notes }` with `onboardingReviewSchema` (`onboardingSchemas.ts:26-30`).
2. `src/services/onboardingService.ts:87` — permission: `onboarding:approve` when `nextStatus === "APPROVED"`, otherwise `onboarding:write`.
3. `onboardingService.ts:89-99` — load in tenant (404), assert transition (422).
4. `onboardingService.ts:102-106` — `updateStatus` with `notes`, `completedAt`, `startedAt`.
5. `onboardingService.ts:112-118` — on `APPROVED`/`COMPLETED`, `workerRepository.setStatus(..., "ACTIVE")`, with no worker-transition check (ran: a `TERMINATED` worker became `ACTIVE`).
6. `onboardingService.ts:120-133` — audit `onboarding.status_changed`.
7. Returns 200 `{ data: case }`.

Consequence: approving onboarding makes the worker `ACTIVE` before any contract exists, so the next compliance scan will raise "Active contract missing" for them (`jobService.ts:66-75`). That may be intended (it is a real follow-up), but it means a freshly approved hire always generates a task.

### Request: Waive a compliance task

1. `src/app/api/compliance/tasks/[complianceTaskId]/route.ts:16-30` — parse `{ complianceTaskId, nextStatus, reason }`.
2. `complianceService.ts:109` — `compliance:resolve` for `DONE`/`WAIVED`, otherwise `compliance:write`.
3. `complianceService.ts:111-121` — load (404), transition (422).
4. `complianceService.ts:123-125` — `BLOCKED`/`WAIVED` without `reason` → 400 `VALIDATION_FAILED` "A reason is required when blocking or waiving a task" (ran, as the re-expressed committed test).
5. `complianceService.ts:127-130` — `blockedReason` updated only for `BLOCKED`; `resolvedAt` for `DONE`/`WAIVED`. The waive reason is stored only in the audit metadata (line 147), not on the task.
6. Returns 200.

### Request: Apply a compensation change

1. `src/app/api/compensation/[compensationChangeId]/route.ts:16-29`.
2. `compensationService.ts:93` — `compensation:write` (approve permission is only for `APPROVED`).
3. `compensationService.ts:95-105` — load, transition must be `SCHEDULED -> APPLIED`.
4. `compensationService.ts:107-109` — effective date in the future → 400 (ran, as the re-expressed committed test).
5. `compensationService.ts:112-116` — stamps `appliedAt`; keeps `approvedBy`/`approvedAt`.
6. Returns 200. The contract salary is unchanged.

## Debugging scenarios

| Symptom | Where to look | Cause |
| --- | --- | --- |
| Build or dev server fails on every API route | `src/lib/http/route-error.ts:3` | comment terminated early by `*/` in `api/*/route` |
| 500 "Something went wrong" when the client sends a malformed body | route `await request.json()` | JSON `SyntaxError` is not mapped to 400 |
| 500 on the very first create in a new database | `prisma/schema.prisma` FKs | no seed: `tenant_demo_001` (and `user_demo_001` for audit) do not exist |
| Worker row exists but the request returned 500 | `auditRepository.append` after the business write | `actorUserId` FK to `User` failed; there is no transaction |
| 422 "Contract cannot move from ACTIVE to ACTIVE" from the Contracts page | `src/app/(app)/contracts/page.tsx:54` | "Advance first contract" sends `ACTIVE` for any status other than `DRAFT` |
| Worker page still shows `DRAFT` after a contract was activated | `src/hooks/useContracts.ts:41-44` | contract mutations invalidate contracts and dashboard, not `["worker", ...]` |
| 400 "Contract cannot activate before onboarding is approved" although an approved case exists | `contractService.ts:117-118` | only the newest case is checked; a newer rejected or in-progress case wins |
| Compliance scan keeps creating the same tasks | `jobService.ts:46-49` | dedupe looks only at `OPEN` tasks; blocked/done/waived copies are invisible |
| A job run stuck in `RUNNING` | `jobService.ts:38-94` | an exception after `startRun` skips `finishRun` |
| 500 on PATCH `/api/workers/[id]` with body `null` | `[workerId]/route.ts:32` | `"nextStatus" in null` throws `TypeError` |

## Exercise ladder

1. **Junior. Goal:** fix the comment in `route-error.ts`. **Check:** `node --check` on a `.mjs` copy passes.
2. **Junior. Goal:** predict the status for a `PATCH /api/contracts/<id>` with `{"nextStatus":"SIGNED"}`. **Check:** 400 `VALIDATION_FAILED`; `SIGNED` is not in `contractStatuses` (`statuses.ts:21-27`). Not run (needs zod).
3. **Mid. Goal:** map malformed JSON to 400. **Check:** wrap `request.json()` (or catch `SyntaxError` in `routeErrorResponse`) and return `VALIDATION_FAILED`; one shared helper avoids touching 15 files twice.
4. **Mid. Goal:** move permission checks ahead of validation without moving them out of services. **Check:** one approach is a per-route `assertPermission` before `parse`; argue whether the duplication is worth the cleaner 403-before-400 behavior.
5. **Senior. Goal:** make the scan crash-safe. **Check:** `try { ... finishRun(SUCCEEDED) } catch (e) { finishRun(FAILED, { error }) ; throw e }`; the scratch "stuck RUNNING" test then sees `FAILED`.
6. **Senior. Goal:** make the scan idempotent. **Check:** dedupe against all non-terminal tasks for the worker (or a deterministic key column with a unique index), and re-run the scratch "BLOCKED duplicates" test: the third scan creates 0.
