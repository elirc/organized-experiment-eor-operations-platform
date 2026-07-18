# Load-Bearing Files

## `prisma/schema.prisma`
- What it does: Defines every persistent entity, enum, and tenant-owned relationship.
- What calls it: Prisma client generation and every repository in `src/repositories/prisma/*.ts`.
- What it calls: Nothing directly; Prisma derives the client from it.
- What would break if it were wrong: Tenant ownership, workflow transitions, and auditability would all become inconsistent or impossible.
- What a junior engineer would likely miswrite here: Forgetting `tenantId`, adding a relation without a back-reference, or modeling status as a free-form string.

## `src/lib/auth/request-context.ts`
- What it does: Resolves session, tenant, and platform override state from the request.
- What calls it: Every route handler under `src/app/api/*/route.ts`.
- What it calls: `verifySessionFromHeaders()` in `src/lib/auth/session.ts`.
- What would break if it were wrong: Tenant isolation and permission enforcement would drift apart.
- What a junior engineer would likely miswrite here: Accepting any tenant id from the client without checking membership.

## `src/lib/auth/guards.ts`
- What it does: Enforces role-based access before services run.
- What calls it: `src/services/*.ts`.
- What it calls: `hasPermission()` from `src/lib/auth/permissions.ts`.
- What would break if it were wrong: Forbidden routes would either leak data or become uselessly blocked.
- What a junior engineer would likely miswrite here: Checking permissions after fetching the record.

## `src/repositories/prisma/workerRepository.ts`
- What it does: Owns all worker queries and writes.
- What calls it: `src/services/workerService.ts`, `src/services/jobService.ts`, `src/services/contractService.ts`, and `src/services/documentService.ts`.
- What it calls: Prisma worker model methods.
- What would break if it were wrong: Worker reads could cross tenant boundaries and corrupt every downstream workflow.
- What a junior engineer would likely miswrite here: Querying by `id` only and forgetting `tenantId`.

## `src/services/workerService.ts`
- What it does: Owns worker create/update/status business rules and audit writes.
- What calls it: `src/app/api/workers/route.ts` and `src/app/api/workers/[workerId]/route.ts`.
- What it calls: `workerRepository` and `auditRepository`.
- What would break if it were wrong: Duplicate prevention, tenant checks, and worker lifecycle audit trails.
- What a junior engineer would likely miswrite here: Letting the repository see raw request payloads without stripping tenant-only fields.

## `src/services/contractService.ts`
- What it does: Owns contract drafting and activation rules.
- What calls it: `src/app/api/contracts/route.ts` and `src/app/api/contracts/[contractId]/route.ts`.
- What it calls: `contractRepository`, `onboardingRepository`, `workerRepository`, and `auditRepository`.
- What would break if it were wrong: Contract activation could bypass onboarding and legal prerequisites.
- What a junior engineer would likely miswrite here: Checking only the contract status and ignoring onboarding approval.

## `src/services/complianceService.ts`
- What it does: Owns compliance task lifecycle and country-rule creation.
- What calls it: `src/app/api/compliance/tasks/route.ts`, `src/app/api/compliance/tasks/[complianceTaskId]/route.ts`, and `src/app/api/country-rules/route.ts`.
- What it calls: `complianceRepository`, `workerRepository`, and `auditRepository`.
- What would break if it were wrong: Compliance exceptions could be waived without reasons, or rules could be written for the wrong tenant.
- What a junior engineer would likely miswrite here: Treating blocked/waived tasks as if they had no audit consequences.

## `src/services/jobService.ts`
- What it does: Runs the compliance scan background workflow and persists the run record.
- What calls it: `src/app/api/jobs/compliance-scan/route.ts`.
- What it calls: The background-job repository and the operational repositories for workers, onboarding, contracts, and compliance.
- What would break if it were wrong: The async workflow would become impossible to debug or would duplicate tasks on every run.
- What a junior engineer would likely miswrite here: Scanning without dedupe checks or without a persisted run status.

## `src/lib/validation/workerSchemas.ts`
- What it does: Validates worker payloads and query filters.
- What calls it: `src/app/api/workers/route.ts` and `src/app/api/workers/[workerId]/route.ts`.
- What it calls: Shared helpers in `src/lib/validation/common.ts`.
- What would break if it were wrong: Bad input would reach the service layer and create inconsistent data.
- What a junior engineer would likely miswrite here: Copying formats from the UI instead of defining the API contract.

## `src/app/api/workers/route.ts`
- What it does: Authenticates, validates, and delegates worker list/create requests.
- What calls it: `src/hooks/useWorkers.ts`.
- What it calls: `buildRequestContext()`, `createWorkerInputSchema`, and `container.workerService`.
- What would break if it were wrong: The browser could bypass guardrails or receive malformed responses.
- What a junior engineer would likely miswrite here: Putting business logic in the route instead of the service.
