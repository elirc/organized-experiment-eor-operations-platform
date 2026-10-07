# Guided Reading Path

> **Expansion cap.** This guide set was expanded to roughly 3x rather than the 5-7x originally targeted (the original docs were already about 4,800 words). The codebase is 79 files under `src/` plus the Prisma schema (4,707 lines, counted with `wc -l`), and most of its 15 route files and 8 repositories repeat one pattern; further material would be padding. Every step below cites lines that were read. Checks marked *(ran)* were executed with `node --experimental-strip-types --test` against the real auth, service and repository code using in-memory fakes (23 tests, 23 pass); anything needing Zod, Next, React or Prisma is marked "not run: needs deps".

**Read this first:** `src/lib/http/route-error.ts` does not parse as committed (its line-3 comment contains `*/` inside `app/api/*/route.ts`), and every route imports it. Keep that in mind when a step says "the route returns ...".

Each step ends with a **Goal** and a **Check**, roughly junior to senior.

## Step 1 — `prisma/schema.prisma`
**Why read this:** This is the domain contract for the entire app. Every repository and workflow service assumes these models and enums are correct.
**What to look for:** The tenant-owned tables, the workflow enums, and the fact that `tenantId` appears on every operational model.
**What to trace:** `src/repositories/prisma/*.ts` reads these models; `src/services/*.ts` depends on their status fields.
**What a junior would likely miss:** The schema is not just persistence. It is also the first place the project decides what counts as a state machine.
**Line anchors:** enums 17-79; `WorkerProfile` 127-156 (unique employee number at 153); `AuditEvent` 279-295 (the `actorUserId` FK to `User` at 283/290); `BackgroundJobRun.status` is a plain `String` at 301.
**Goal:** find the foreign key that makes audit writes fail without seed data. **Check:** `AuditEvent.actorUserId -> User.id`; the header's `userId` must exist as a `User` row.

## Step 2 — `src/lib/auth/session.ts`
**Why read this:** This is where request identity starts.
**What to look for:** `verifySessionFromHeaders()` and how the demo headers become a typed `SessionUser`.
**What to trace:** `src/lib/auth/request-context.ts` calls this file; every route handler eventually depends on the session it returns.
**What a junior would likely miss:** The session parser is security-sensitive even in a learning project because bad parsing can turn into a bad permission decision.
**Line anchors:** `parseTenantMemberships` 16-37; required headers 40-47; the code's own warning at 44.
**Goal:** explain why the "Invalid tenant role in session header" message never reaches a client. **Check:** it is thrown inside the `try` (line 26) and replaced by the `catch` at 34-36; *(ran)* a `"GOD"` role yields the generic message.

## Step 3 — `src/lib/auth/request-context.ts`
**Why read this:** This file resolves the active tenant and blocks tenant mismatches before services run.
**What to look for:** `buildRequestContext()` and the `requireTenant` branch.
**What to trace:** `src/app/api/*/route.ts` calls it; `src/lib/auth/guards.ts` consumes the returned context.
**What a junior would likely miss:** Tenant selection is not the same thing as authentication.
**Line anchors:** non-tenant branch 24-26; missing tenant 28-30; membership + override 33-38; returned scope 40-48.
**Goal:** list what a platform `SUPPORT` user can do in a tenant they do not belong to. **Check:** only the six read permissions in `permissions.ts:38`, because `tenantRole` is `null`; *(ran)* the override path returns `isPlatformOverride: true`, a flag no service reads.

## Step 4 — `src/lib/auth/permissions.ts`
**Why read this:** This is the actual role matrix.
**What to look for:** The difference between `platformRolePermissions` and `tenantRolePermissions`.
**What to trace:** `src/lib/auth/guards.ts` calls `hasPermission()`; service methods rely on it indirectly.
**What a junior would likely miss:** Support-style platform roles are intentionally separate from tenant roles.
**Line anchors:** `permissions` array 10-32 (21 entries); platform table 36-40; tenant table 42-85; `hasPermission` 87-103.
**Goal:** find the one permission `TENANT_ADMIN` lacks. **Check:** `job:run` (line 43); *(ran)* filtering all 21 permissions leaves exactly that one.

## Step 5 — `src/lib/auth/guards.ts`
**Why read this:** This is where permission denial becomes a thrown error.
**What to look for:** `assertPermission()` and `requireTenantContext()`.
**What to trace:** `src/services/*.ts` calls these guards at the top of each public method.
**What a junior would likely miss:** The guard belongs before the repository call, not after it.
**Line anchors:** `requireTenantContext` 12-17; `assertPermission` 19-31; unused `assertPlatformOrTenantAdmin` 33-40.
**Goal:** state where the guard sits relative to Zod validation. **Check:** after it; routes parse first and services check permission first, so a `VIEWER` with a bad body gets 400, not 403.

## Step 6 — `src/lib/validation/common.ts`
**Why read this:** It shows the shared input primitives used by every feature schema.
**What to look for:** `countryCodeSchema`, `currencyCodeSchema`, and `isoDateSchema`.
**What to trace:** `src/lib/validation/*.ts` reuses these helpers.
**What a junior would likely miss:** Reusing helper schemas prevents tiny validation inconsistencies from spreading.
**Line anchors:** `trimmedString` 10-14; `emailSchema` 16; country 18-22; currency 24-28; `isoDateSchema = z.coerce.date()` 30; money 32; `idSchema` 34 (exported but unused by the other schemas, which repeat `z.string().trim().min(8)` inline).
**Goal:** find the coercion edge case. **Check:** `z.coerce.date()` passes the value to `new Date(...)`, and `new Date(null)` is the 1970 epoch (checked in Node); the Zod side is not run (needs zod).

## Step 7 — `src/lib/validation/workerSchemas.ts`
**Why read this:** This is the first concrete Zod boundary for a business entity.
**What to look for:** `createWorkerInputSchema`, `updateWorkerInputSchema`, and `workerStatusUpdateSchema`.
**What to trace:** `src/app/api/workers/route.ts` and `src/app/api/workers/[workerId]/route.ts` call these parsers before the service layer.
**What a junior would likely miss:** Validation here is the contract; the service should not have to rediscover field formats.
**Line anchors:** list query 12-16; create 18-32; update 36-38; status 40-43.
**Goal:** spot the field the update schema should not accept. **Check:** `tenantId` (inherited through `.partial()`); together with `workerRepository.update` writing by `id` only, *(ran with a fake Prisma)* it moves a worker to another tenant.

## Step 8 — `src/repositories/prisma/workerRepository.ts`
**Why read this:** It shows the repository pattern in its purest form.
**What to look for:** Every method includes `tenantId` in the query shape.
**What to trace:** `src/services/workerService.ts` calls it for reads and writes; `src/services/jobService.ts` uses it for scans.
**What a junior would likely miss:** A repository that “mostly” scopes by tenant is still a data leak waiting to happen.
**Line anchors:** `create` 19-40; `update` 42-54; `findById` 56-63; `findByEmail` 65-72; `findByEmployeeNumber` 74-81; `list` 83-108; `setStatus` 110-125; `countByStatus` 127-137.
**Correction:** "Every method includes `tenantId` in the query shape" is true for the reads, but `update` and `setStatus` write with `where: { id: workerId }` after a tenant-scoped `findFirst`. The check prevents touching another tenant's row; it does not stop `data.tenantId` from moving this tenant's row elsewhere.
**Goal:** rewrite `update` so tenant scope is part of the write. **Check:** `updateMany({ where: { id, tenantId }, data })` (then re-read), and `data` typed without `tenantId`.

## Step 9 — `src/services/workerService.ts`
**Why read this:** This is the service-layer pattern the rest of the app follows.
**What to look for:** Permission checks, duplicate prevention, tenant checks, and audit writes in one method.
**What to trace:** `src/app/api/workers/route.ts` calls `createWorker()` and `listWorkers()`; `src/repositories/prisma/auditRepository.ts` receives the event.
**What a junior would likely miss:** The service owns business rules, not the route handler and not the React form.
**Line anchors:** transitions 19-24; `listWorkers` 31-36; `getWorker` 38-46; `createWorker` 48-102; `updateWorker` 104-149; `changeWorkerStatus` 151-183.
**Goal:** compare the checks in `createWorker` and `updateWorker`. **Check:** create checks email **and** employee number (72-83); update checks only email (127-132), *(ran)* so an update can duplicate an employee number.

## Step 10 — `src/services/contractService.ts`
**Why read this:** It demonstrates a workflow with a prerequisite outside its own table.
**What to look for:** `changeContractStatus()` and the onboarding approval gate before activation.
**What to trace:** `src/app/api/contracts/[contractId]/route.ts` calls it; `src/repositories/prisma/onboardingRepository.ts` supplies the approval state.
**What a junior would likely miss:** Some state transitions depend on another entity’s state, not just the local enum.
**Line anchors:** transitions 23-29; activation gate 116-122; worker side effect 134-140.
**Goal:** find the side effect that skips the worker state machine. **Check:** `workerRepository.setStatus(..., "ACTIVE")` at 136; *(ran)* it re-activates a `TERMINATED` worker.

## Step 11 — `src/services/jobService.ts`
**Why read this:** It is the only async workflow in the build and shows operational thinking.
**What to look for:** `runComplianceScan()` and the job-run record creation/finish pattern.
**What to trace:** `src/app/api/jobs/compliance-scan/route.ts` calls it; it in turn calls worker, onboarding, contract, and compliance repositories.
**What a junior would likely miss:** Background jobs need observability and dedupe logic or they become noisy and opaque.
**Line anchors:** permission 34; `startRun` 38-40; loop 45-76; audit 78-89; `finishRun` 91-94.
**Goal:** name two ways the run record can mislead an operator. **Check:** a crash leaves it `RUNNING` (*(ran)*), and `finishRun` overwrites the `summary` that held `initiatedBy` (`backgroundJobRepository.ts:24-33`).

## Step 12 — `src/app/(app)/workers/page.tsx`
**Why read this:** It shows the browser-side entry into the worker CRUD flow.
**What to look for:** `useWorkers()` and `useCreateWorkerMutation()` using the demo headers.
**What to trace:** The hook calls `src/lib/http/client.ts`, which sends the request to `src/app/api/workers/route.ts`.
**What a junior would likely miss:** Frontend code should not decide business rules; it should just make the request that the backend will enforce.
**Line anchors:** search state 15-16; create button 47-63.
**Goal:** say what the page shows when a request fails. **Check:** nothing specific: it renders `workers.data?.data ?? []` (line 39) and never reads `isError` or the mutation's error, even though `requestJson` throws a useful message (`client.ts:17-20`).

## Step 13 — `src/lib/http/route-error.ts` and `src/lib/http/validation.ts`
**Why read this:** every route's `catch` block is `validationErrorResponse(error) ?? routeErrorResponse(error)`.
**What to look for:** `AppError` → its own status; `ZodError` → 400 with `issues`; anything else → 500.
**Goal:** find the bug in the first file. **Check:** line 3's comment contains `*/`; `node --check` fails *(ran)*.

## Step 14 — `src/server/container.ts`
**Why read this:** the composition root; the only place that knows which repository each service gets.
**What to look for:** `createAppContainer(db = prisma)` at line 26; eight repositories (28-35); eight services (37-83).
**Goal:** explain how the service tests avoid a database. **Check:** they skip the container and call `createXService({...})` with `vi.fn()` fakes; the scratch suite did the same with plain objects.

## Step 15 — the test files
**Why read this:** they show what the authors considered risky.
**What to look for:** 8 files, one `it` each: 5 service tests, 1 repository test, 1 schema test, 1 route test.
**Goal:** find the test that cannot pass. **Check:** `src/app/api/workers/route.test.ts` mocks the service that contains the permission check (lines 8-15), so the route would return 201; it also imports the unparseable `route-error.ts`. Read, not run (needs vitest).
