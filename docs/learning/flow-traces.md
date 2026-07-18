# Flow Traces

## Flow: Create worker profile
1. `src/app/(app)/workers/page.tsx` - user clicks `Create demo worker`, which calls `useCreateWorkerMutation().mutate()`
2. `src/hooks/useWorkers.ts` - `useCreateWorkerMutation()` fires `POST /api/workers`
3. `src/lib/http/client.ts` - `requestJson()` sends the JSON body and demo headers
4. `src/app/api/workers/route.ts` - `POST()` builds request context and parses `createWorkerInputSchema`
5. `src/lib/auth/request-context.ts` - `buildRequestContext()` resolves tenant scope
6. `src/lib/validation/workerSchemas.ts` - `createWorkerInputSchema.parse()` rejects malformed input
7. `src/services/workerService.ts` - `createWorker()` checks `worker:write`, enforces uniqueness, and writes audit data
8. `src/repositories/prisma/workerRepository.ts` - `create()` persists the worker under the tenant boundary
9. `src/repositories/prisma/auditRepository.ts` - `append()` records the creation event
10. Returns `201` with `{ data: worker }`

## Flow: Advance a contract
1. `src/app/(app)/contracts/page.tsx` - user clicks `Advance first contract`, which calls `useContractStatusMutation().mutate()`
2. `src/hooks/useContracts.ts` - `useContractStatusMutation()` fires `PATCH /api/contracts/[contractId]`
3. `src/lib/http/client.ts` - `requestJson()` sends the JSON body and demo headers
4. `src/app/api/contracts/[contractId]/route.ts` - `PATCH()` builds context and parses `contractLifecycleSchema`
5. `src/lib/auth/request-context.ts` - `buildRequestContext()` confirms the active tenant
6. `src/lib/validation/contractSchemas.ts` - `contractLifecycleSchema.parse()` validates the next state
7. `src/services/contractService.ts` - `changeContractStatus()` checks the approval gate and state transition rules
8. `src/repositories/prisma/onboardingRepository.ts` - `findByWorkerId()` checks onboarding approval
9. `src/repositories/prisma/contractRepository.ts` - `updateStatus()` persists the status change
10. `src/repositories/prisma/workerRepository.ts` - `setStatus()` marks the worker active
11. Returns `200` with `{ data: contract }`

## Flow: Reject an under-privileged worker create request
1. `src/app/api/workers/route.ts` - `POST()` builds tenant context and calls the service
2. `src/lib/auth/request-context.ts` - `buildRequestContext()` accepts the tenant membership
3. `src/services/workerService.ts` - `createWorker()` calls `assertPermission(context, "worker:write")`
4. `src/lib/auth/guards.ts` - `assertPermission()` delegates to `hasPermission()` and throws `ForbiddenError`
5. `src/lib/http/route-error.ts` - `routeErrorResponse()` maps the error into JSON
6. Returns `403` with `{ error: { code: "FORBIDDEN" } }`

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
