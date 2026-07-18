# Guided Reading Path

## Step 1 — `prisma/schema.prisma`
**Why read this:** This is the domain contract for the entire app. Every repository and workflow service assumes these models and enums are correct.
**What to look for:** The tenant-owned tables, the workflow enums, and the fact that `tenantId` appears on every operational model.
**What to trace:** `src/repositories/prisma/*.ts` reads these models; `src/services/*.ts` depends on their status fields.
**What a junior would likely miss:** The schema is not just persistence. It is also the first place the project decides what counts as a state machine.

## Step 2 — `src/lib/auth/session.ts`
**Why read this:** This is where request identity starts.
**What to look for:** `verifySessionFromHeaders()` and how the demo headers become a typed `SessionUser`.
**What to trace:** `src/lib/auth/request-context.ts` calls this file; every route handler eventually depends on the session it returns.
**What a junior would likely miss:** The session parser is security-sensitive even in a learning project because bad parsing can turn into a bad permission decision.

## Step 3 — `src/lib/auth/request-context.ts`
**Why read this:** This file resolves the active tenant and blocks tenant mismatches before services run.
**What to look for:** `buildRequestContext()` and the `requireTenant` branch.
**What to trace:** `src/app/api/*/route.ts` calls it; `src/lib/auth/guards.ts` consumes the returned context.
**What a junior would likely miss:** Tenant selection is not the same thing as authentication.

## Step 4 — `src/lib/auth/permissions.ts`
**Why read this:** This is the actual role matrix.
**What to look for:** The difference between `platformRolePermissions` and `tenantRolePermissions`.
**What to trace:** `src/lib/auth/guards.ts` calls `hasPermission()`; service methods rely on it indirectly.
**What a junior would likely miss:** Support-style platform roles are intentionally separate from tenant roles.

## Step 5 — `src/lib/auth/guards.ts`
**Why read this:** This is where permission denial becomes a thrown error.
**What to look for:** `assertPermission()` and `requireTenantContext()`.
**What to trace:** `src/services/*.ts` calls these guards at the top of each public method.
**What a junior would likely miss:** The guard belongs before the repository call, not after it.

## Step 6 — `src/lib/validation/common.ts`
**Why read this:** It shows the shared input primitives used by every feature schema.
**What to look for:** `countryCodeSchema`, `currencyCodeSchema`, and `isoDateSchema`.
**What to trace:** `src/lib/validation/*.ts` reuses these helpers.
**What a junior would likely miss:** Reusing helper schemas prevents tiny validation inconsistencies from spreading.

## Step 7 — `src/lib/validation/workerSchemas.ts`
**Why read this:** This is the first concrete Zod boundary for a business entity.
**What to look for:** `createWorkerInputSchema`, `updateWorkerInputSchema`, and `workerStatusUpdateSchema`.
**What to trace:** `src/app/api/workers/route.ts` and `src/app/api/workers/[workerId]/route.ts` call these parsers before the service layer.
**What a junior would likely miss:** Validation here is the contract; the service should not have to rediscover field formats.

## Step 8 — `src/repositories/prisma/workerRepository.ts`
**Why read this:** It shows the repository pattern in its purest form.
**What to look for:** Every method includes `tenantId` in the query shape.
**What to trace:** `src/services/workerService.ts` calls it for reads and writes; `src/services/jobService.ts` uses it for scans.
**What a junior would likely miss:** A repository that “mostly” scopes by tenant is still a data leak waiting to happen.

## Step 9 — `src/services/workerService.ts`
**Why read this:** This is the service-layer pattern the rest of the app follows.
**What to look for:** Permission checks, duplicate prevention, tenant checks, and audit writes in one method.
**What to trace:** `src/app/api/workers/route.ts` calls `createWorker()` and `listWorkers()`; `src/repositories/prisma/auditRepository.ts` receives the event.
**What a junior would likely miss:** The service owns business rules, not the route handler and not the React form.

## Step 10 — `src/services/contractService.ts`
**Why read this:** It demonstrates a workflow with a prerequisite outside its own table.
**What to look for:** `changeContractStatus()` and the onboarding approval gate before activation.
**What to trace:** `src/app/api/contracts/[contractId]/route.ts` calls it; `src/repositories/prisma/onboardingRepository.ts` supplies the approval state.
**What a junior would likely miss:** Some state transitions depend on another entity’s state, not just the local enum.

## Step 11 — `src/services/jobService.ts`
**Why read this:** It is the only async workflow in the build and shows operational thinking.
**What to look for:** `runComplianceScan()` and the job-run record creation/finish pattern.
**What to trace:** `src/app/api/jobs/compliance-scan/route.ts` calls it; it in turn calls worker, onboarding, contract, and compliance repositories.
**What a junior would likely miss:** Background jobs need observability and dedupe logic or they become noisy and opaque.

## Step 12 — `src/app/(app)/workers/page.tsx`
**Why read this:** It shows the browser-side entry into the worker CRUD flow.
**What to look for:** `useWorkers()` and `useCreateWorkerMutation()` using the demo headers.
**What to trace:** The hook calls `src/lib/http/client.ts`, which sends the request to `src/app/api/workers/route.ts`.
**What a junior would likely miss:** Frontend code should not decide business rules; it should just make the request that the backend will enforce.
