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
- What calls it: `src/services/workerService.ts`, `src/services/jobService.ts`, `src/services/contractService.ts`, and `src/services/documentService.ts`; also `onboardingService.ts` (`findById`, `setStatus`), `compensationService.ts` and `complianceService.ts` (`findById`), and `dashboardService.ts` (`countByStatus`). (The original list omitted the last four; `src/server/container.ts:38-82` passes `workerRepository` to all eight services.)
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

---

## Additional load-bearing files (added in review)

### `src/lib/http/route-error.ts`
- What it does: Maps `AppError` subclasses to their status and everything else to 500 (lines 10-32).
- What calls it: all 15 route files.
- What it calls: `AppError` from `src/lib/errors.ts`.
- What is wrong today: line 3 of its header comment (`app/api/*/route.ts`) contains `*/`, which ends the comment; `node --check` fails *(ran)*. One typo in a comment disables the entire API.
- What a junior engineer would likely miswrite here: writing glob paths with `/*` or `*/` inside block comments.

### `src/lib/auth/session.ts`
- What it does: Turns headers into a `SessionUser` (lines 39-56).
- What calls it: `request-context.ts:21`.
- What would break if it were wrong: Every permission and tenant decision downstream trusts its output.
- What a junior engineer would likely miswrite here: treating it as authentication; it only parses what the client asserts (line 44 says so).

### `src/repositories/prisma/workerRepository.ts` (update path)
- What is wrong today: `update` (42-54) writes `data` with `where: { id }`, and the worker PATCH route can put `tenantId` into `data` *(ran with a fake Prisma)*.

### `src/services/jobService.ts` (failure path)
- What is wrong today: no `try/finally`, so a failure leaves the run `RUNNING` *(ran)*; dedupe sees only `OPEN` tasks *(ran)*.

### `src/server/container.ts`
- What it does: Builds all repositories from one `db` and wires them into eight services (lines 26-84).
- What calls it: every route file at module load.
- What would break if it were wrong: a service handed the wrong repository would still type-check only if the shapes matched; the explicit object literal keeps this reviewable.
- What a junior engineer would likely miswrite here: creating a new `PrismaClient` per route instead of passing the shared `prisma` default (line 26).

## Status of each load-bearing file

| File | Loads under Node's TS stripper? | Exercised in review | Open finding |
| --- | --- | --- | --- |
| `prisma/schema.prisma` | n/a | read | no seed; audit FK to `User`; cascade deletes audit |
| `src/lib/auth/request-context.ts` | yes | yes | header-asserted platform role |
| `src/lib/auth/guards.ts` | yes | yes | `assertPlatformOrTenantAdmin` unused |
| `src/lib/http/route-error.ts` | **no** | `node --check` | comment terminates early |
| `src/repositories/prisma/workerRepository.ts` | yes | yes (fake Prisma) | update writes by id with caller-supplied data |
| `src/services/workerService.ts` | yes | yes | update skips employee-number check; passes `tenantId` through |
| `src/services/contractService.ts` | yes | yes | re-activates terminated workers; newest-case-only gate |
| `src/services/complianceService.ts` | yes | yes | waive reason stored only in audit; `generateComplianceTaskForWorker` unused and unaudited |
| `src/services/jobService.ts` | yes | yes | stuck runs; dedupe gap |
| `src/lib/validation/workerSchemas.ts` | not loaded (needs zod) | read | update schema inherits `tenantId` |
| `src/app/api/workers/route.ts` | not loaded (needs zod, and imports `route-error.ts`) | read | validation before permission |

"Loads" means the module was imported by a scratch script under `node --experimental-strip-types` (26 of the 27 dependency-free modules load; `route-error.ts` is the exception). No `tsc` type-check was run (needs deps).

## Exercise ladder

1. **Junior. Goal:** pick the single file whose breakage affects the most routes. **Check:** `route-error.ts` (all 15).
2. **Mid. Goal:** identify which load-bearing files the committed tests touch. **Check:** the five services with tests, `workerRepository.ts`, `workerSchemas.ts`, and `workers/route.ts` (whose test mocks the service away); `request-context.ts`, `session.ts`, `permissions.ts` and `route-error.ts` have no direct test.
3. **Senior. Goal:** propose a CI gate that would have caught the comment bug and the route-test mismatch. **Check:** `tsc --noEmit` catches the first; running the existing suite catches the second, because the route test would fail on its 403 assertion.
