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
