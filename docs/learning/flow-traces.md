# Flow Traces

> **How to read these traces.** Line numbers were checked against the committed files. Steps marked *(ran)* were executed against the real service/repository code with in-memory fakes (`node --experimental-strip-types --test`, 23 scratch tests, all passing). Route, Zod, React and Prisma steps are *not run: needs deps*. All HTTP traces assume the comment bug in `src/lib/http/route-error.ts:3` is fixed; as committed, no route module parses.

## Flow: Create worker profile
1. `src/app/(app)/workers/page.tsx:47-63` - user clicks `Create demo worker`, which calls `useCreateWorkerMutation().mutate()` with a hard-coded body: ``employeeNumber: `E-${Math.floor(Math.random() * 10000)}` `` (line 52), a `Date.now()` email (line 55), `employmentType: "EOR"`.
2. `src/hooks/useWorkers.ts:23-32` - `useCreateWorkerMutation()` fires `POST /api/workers`; on success invalidates `["workers", tenant]` and `["dashboard", tenant]`.
3. `src/lib/http/client.ts:8-23` - `requestJson()` sends the JSON body and demo headers; on a non-2xx response it throws `new Error(error?.error?.message ?? "Request failed")`.
4. `src/app/api/workers/route.ts:32-43` - `POST()` builds request context (line 34) and parses `createWorkerInputSchema` (line 37)
5. `src/lib/auth/request-context.ts:17-49` - `buildRequestContext()` resolves tenant scope
6. `src/lib/validation/workerSchemas.ts:18-32` - `createWorkerInputSchema.parse()` rejects malformed input
7. `src/services/workerService.ts:48-102` - `createWorker()` checks `worker:write` (66), tenant match (68-70), email and employee-number uniqueness in parallel (72-83), strips `tenantId` (86) and writes audit data (88-100)
8. `src/repositories/prisma/workerRepository.ts:19-40` - `create()` persists the worker with `status: "DRAFT"` (line 37) under the tenant boundary
9. `src/repositories/prisma/auditRepository.ts:23-37` - `append()` records `worker.created`
10. Returns `201` with `{ data: worker }`

Hazards on this path: the random employee number has only 10,000 values, so collisions (409) become likely after a few dozen demo workers; the uniqueness checks are read-then-write, so two simultaneous creates can both pass and the second then fails on the database unique index (`schema.prisma:153`) as a 500.

## Flow: Advance a contract
1. `src/app/(app)/contracts/page.tsx:51-57` - user clicks `Advance first contract`, which calls `useContractStatusMutation().mutate()` with `firstContract?.status === "DRAFT" ? "PENDING_SIGNATURE" : "ACTIVE"` (line 54). "First" is the newest contract, because the list is ordered `createdAt desc` (`contractRepository.ts:57-59`).
2. `src/hooks/useContracts.ts:32-46` - `useContractStatusMutation()` fires `PATCH /api/contracts/[contractId]`
3. `src/lib/http/client.ts:8-23` - `requestJson()` sends the JSON body and demo headers
4. `src/app/api/contracts/[contractId]/route.ts:16-30` - `PATCH()` builds context and parses `contractLifecycleSchema`
5. `src/lib/auth/request-context.ts:17-49` - `buildRequestContext()` confirms the active tenant
6. `src/lib/validation/contractSchemas.ts:23-26` - `contractLifecycleSchema.parse()` validates the next state
7. `src/services/contractService.ts:102-122` - `changeContractStatus()` checks `contract:activate` (102), loads the contract (104-107), asserts the transition (109-114) and, for `ACTIVE`, the onboarding gate (116-122)
8. `src/repositories/prisma/onboardingRepository.ts:36-46` - `findByWorkerId()` returns cases newest first; only `[0]` is inspected
9. `src/repositories/prisma/contractRepository.ts:64-79` - `updateStatus()` persists the status change with `signedAt`/`endedAt`
10. `src/repositories/prisma/workerRepository.ts:110-125` - `setStatus()` marks the worker active (via `contractService.ts:134-140`), without a worker-transition check
11. Returns `200` with `{ data: contract }`

*(ran)* With a `TERMINATED` worker and an approved onboarding case, step 10 set the worker to `ACTIVE`. With cases `[REJECTED, APPROVED]` (newest first), step 7 rejected activation. The page only invalidates contract and dashboard queries (`useContracts.ts:41-44`), so an open worker detail page keeps showing the old worker status. Clicking the button again on an `ACTIVE` contract sends `ACTIVE` and gets 422.

## Flow: Reject an under-privileged worker create request
1. `src/app/api/workers/route.ts:32-38` - `POST()` builds tenant context, parses the body, and calls the service
2. `src/lib/auth/request-context.ts:33-38` - `buildRequestContext()` accepts the tenant membership
3. `src/services/workerService.ts:66` - `createWorker()` calls `assertPermission(context, "worker:write")`
4. `src/lib/auth/guards.ts:19-31` - `assertPermission()` delegates to `hasPermission()` and throws `ForbiddenError("Missing permission: worker:write")`
5. `src/lib/http/route-error.ts:10-21` - `routeErrorResponse()` maps the error into JSON
6. Returns `403` with `{ error: { code: "FORBIDDEN" } }`

*(ran)* `hasPermission` returns `false` for `VIEWER` and every non-read permission. The committed test for this flow mocks the service away; see `testing-rationale.md` for why it cannot observe this 403.

## Flow: Create compensation change
1. `src/app/(app)/compensation/page.tsx` - user clicks `Create demo salary change`, which calls `useCreateCompensationMutation().mutate()`
2. `src/hooks/useCompensation.ts` - `useCreateCompensationMutation()` fires `POST /api/compensation`
3. `src/lib/http/client.ts` - `requestJson()` sends the JSON body and demo headers
4. `src/app/api/compensation/route.ts` - `POST()` builds context and parses `createCompensationChangeSchema`
5. `src/lib/auth/request-context.ts` - tenant scope is resolved
6. `src/lib/validation/compensationSchemas.ts` - the create schema rejects malformed money and date values
7. `src/services/compensationService.ts` - `createCompensationChange()` checks permission, tenant ownership, and worker existence
8. `src/repositories/prisma/compensationRepository.ts` - `create()` persists the change request
9. `src/repositories/prisma/auditRepository.ts` - `append()` records the proposal
10. Returns `201` with `{ data: compensationChange }`

Line anchors: route `src/app/api/compensation/route.ts:28-39`; schema `compensationSchemas.ts:12-25` (the `.refine` at 22-25 rejects `previousSalary === newSalary`); service `compensationService.ts:43-84` (permission 55, tenant 57-59, worker 61-64, strip 67, create 68, audit 69-82); repository `compensationRepository.ts:12-27` (status `PROPOSED`). The page's demo body uses `workerId: "worker_demo_001"` (`compensation/page.tsx:37`), which no seed creates, so on a fresh database this flow ends in 404 "Worker profile not found" at step 7. The page has no approve/schedule/apply buttons; those transitions are only reachable through `PATCH /api/compensation/[compensationChangeId]`.

## Flow: Background compliance scan
1. `src/app/api/jobs/compliance-scan/route.ts` - `POST()` triggers the job
2. `src/lib/auth/request-context.ts` - `buildRequestContext()` verifies tenant access for the job request
3. `src/services/jobService.ts` - `runComplianceScan()` starts the job run and scans active workers
4. `src/repositories/prisma/backgroundJobRepository.ts` - `startRun()` creates the persisted job record
5. `src/repositories/prisma/workerRepository.ts` - `list()` returns active workers for the tenant
6. `src/repositories/prisma/onboardingRepository.ts` - `findByWorkerId()` checks onboarding status
7. `src/repositories/prisma/contractRepository.ts` - `listByWorkerId()` checks contract state
8. `src/repositories/prisma/complianceRepository.ts` - `createTask()` creates missing follow-up tasks
9. `src/repositories/prisma/auditRepository.ts` - `append()` records the job completion
10. `src/repositories/prisma/backgroundJobRepository.ts` - `finishRun()` closes the run
11. Returns `202` with `{ data: { scannedWorkers, createdTasks } }`

Line anchors: route `jobs/compliance-scan/route.ts:14-23`; permission `jobService.ts:34`; `startRun` 38-40; worker list 42; per-worker loop 45-76 (three sequential queries per worker: 46-51); onboarding task 55-64; contract task 66-75; audit 78-89; `finishRun` 91-94.

The core of the loop (`jobService.ts:52-55`):

```ts
        const approvedOnboarding = onboardingCases[0]?.status === "APPROVED" || onboardingCases[0]?.status === "COMPLETED";
        const activeContract = contracts[0]?.status === "ACTIVE";

        if (!approvedOnboarding && !openTasks.some((task) => task.title === "Onboarding approval missing")) {
```

Observations, each *(ran)* with fakes:

- One active worker with no onboarding and no contract yields `{ scannedWorkers: 1, createdTasks: 2 }` and a `SUCCEEDED` run (same as the committed `jobService.test.ts`).
- Running again creates 0 (dedupe by title among `OPEN` tasks).
- After the two tasks are moved to `BLOCKED`, the next run creates 2 more: dedupe ignores non-`OPEN` tasks.
- If the worker query throws, the run stays `RUNNING` (no `finishRun` on failure).
- Only the newest contract is inspected (`contracts[0]`): a worker whose newest contract is a `DRAFT` renewal while an older one is `ACTIVE` would be flagged. This follows from the code; not separately run.
- The audit event has `actorType: "SYSTEM"` and no `actorUserId` (lines 80-81), even though the run was user-initiated; the initiator is in the run's `summary` instead (line 39), and that summary is then **overwritten** by `finishRun` with `{ scannedWorkers, createdTasks }` (`backgroundJobRepository.ts:24-33`), so `initiatedBy` is lost after completion.

## Flow: Approve onboarding and activate the worker

1. `PATCH /api/onboarding/[onboardingCaseId]` → `src/app/api/onboarding/[onboardingCaseId]/route.ts:16-30`.
2. `src/lib/validation/onboardingSchemas.ts:26-30` — `nextStatus` must be one of the six onboarding statuses.
3. `src/services/onboardingService.ts:87` — `onboarding:approve` for `APPROVED`.
4. `onboardingService.ts:94-99` — only `READY_FOR_REVIEW -> APPROVED` is allowed.
5. `onboardingService.ts:102-106` — update with notes and timestamps.
6. `onboardingService.ts:112-118` — `workerRepository.setStatus(..., "ACTIVE")`.
7. `onboardingService.ts:120-133` — audit.

No page calls this route (no onboarding page exists under `src/app/(app)`, and no hook targets `/api/onboarding`), so onboarding is API-only. *(ran)* a `TERMINATED` worker is re-activated at step 6.

## Flow: Edit a worker profile (and the cross-tenant hole)

1. `src/app/api/workers/[workerId]/route.ts:27-48` — `PATCH()`; if the body has `nextStatus` it takes the status branch (32-36), otherwise the profile branch (38-44).
2. Profile branch: `updateWorkerInputSchema.parse({ ...body, workerId })` (line 38). The schema is `createWorkerInputSchema.partial().extend(...)` (`workerSchemas.ts:36-38`), so `tenantId` and `employeeNumber` are accepted.
3. `src/services/workerService.ts:104-149` — `updateWorker()` checks `worker:write`, loads the worker in-tenant, checks email uniqueness only if the email changes (127-132), then passes every other field to the repository (133-134) and audits `metadata: input` (146).
4. `src/repositories/prisma/workerRepository.ts:42-54` — `findFirst({ id, tenantId })`, then `update({ where: { id }, data })`.

*(ran with a fake Prisma)* `{ workerId: "w1", tenantId: "tenant_victim_99" }` changed the stored row's `tenantId`; `{ workerId: "w2", employeeNumber: "E-1" }` created a duplicate employee number. Steps 1-2 were not run (needs Next and Zod).

## Exercise ladder

1. **Junior. Goal:** trace `POST /api/documents` in this format. **Check:** you cite `documents/route.ts:16-27`, `documentSchemas.ts:11-19`, `documentService.ts:33-75`, `documentRepository.ts:12-27`, and notice `entityId` is never checked for existence.
2. **Junior. Goal:** find which flows have no UI. **Check:** onboarding, documents, compliance task creation/transition, country-rule creation, the compliance scan, and every compensation transition after `PROPOSED`.
3. **Mid. Goal:** explain why the compliance scan flags a just-approved hire. **Check:** onboarding approval activates the worker (step 6 above) before any contract is active, so "Active contract missing" is raised until a contract is activated.
4. **Senior. Goal:** decide whether contract activation or onboarding approval should own worker activation. **Check:** your answer removes one of the two `setStatus("ACTIVE")` calls, routes the remaining one through `workerTransitions`, and updates the scan's expectations accordingly.
