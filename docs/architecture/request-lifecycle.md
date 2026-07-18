# Request Lifecycle

Request: Create a worker profile
1. `src/app/api/workers/route.ts` — `POST()` reads the request body, calls `buildRequestContext()`, validates with `createWorkerInputSchema.parse()`, and delegates to `container.workerService.createWorker()`.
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
7. `src/repositories/prisma/complianceRepository.ts` — `createTask()` persists the missing follow-up task and `finishRun()` closes the job record.
8. `src/repositories/prisma/auditRepository.ts` — `append()` records the job completion event.
9. Returns `202` with `{ data: { scannedWorkers, createdTasks } }`.

Request: Viewer tries to create a worker and gets rejected
1. `src/app/api/workers/route.ts` — `POST()` builds tenant context and forwards the body to `workerService.createWorker()`.
2. `src/lib/auth/request-context.ts` — `buildRequestContext()` accepts the tenant because the user is a tenant member.
3. `src/services/workerService.ts` — `createWorker()` calls `assertPermission(context, "worker:write")`.
4. `src/lib/auth/guards.ts` — `assertPermission()` delegates to `hasPermission()` and throws `ForbiddenError` for the `VIEWER` role.
5. `src/lib/http/route-error.ts` — `routeErrorResponse()` converts the error into the JSON error shape.
6. Returns `403` with `{ error: { code: "FORBIDDEN" } }`.
