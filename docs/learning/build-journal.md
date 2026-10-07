# Build Journal

## Decision Log

### Multi-tenancy
- Options considered: single-tenant app, separate database per tenant, shared database with explicit `tenantId`.
- Pros/cons: single-tenant would be simpler but unrealistic; separate databases improve isolation but add a lot of operational overhead; shared `tenantId` keeps the code teachable and mirrors many SaaS products, but it demands disciplined repository filters.
- Chosen: shared database with explicit tenant scoping.
- Why: it gives the best learning value for an EOR platform and makes the isolation rules visible in code.

### Data access stack
- Options considered: Prisma, Drizzle, and raw SQL.
- Pros/cons: raw SQL is flexible but verbose for a learning project; Drizzle is great for SQL-first teams but the schema-to-service story is slightly less familiar to juniors; Prisma makes the model-to-repository boundary very explicit.
- Chosen: Prisma.
- Why: the project is relationship-heavy, and Prisma makes the entity graph and tenant-owned model shape easy to review.

### Browser data flow
- Options considered: server actions, tRPC, and REST + React Query.
- Pros/cons: server actions reduce boilerplate but hide the request flow; tRPC is elegant but less useful when the goal is to teach route boundaries; REST + React Query makes the request path easy to trace file-by-file.
- Chosen: REST APIs + React Query.
- Why: the teaching requirement values explicit request lifecycle tracing, which this stack supports best.

## Stage 1 - Scaffold and stack choice
- Built the Next.js, TypeScript, Prisma, Tailwind, Zod, and React Query foundation in `package.json`, `tsconfig.json`, `tailwind.config.ts`, and `next.config.mjs`.
- Chose Prisma over Drizzle because the domain is relationship-heavy and the codebase benefits from a schema-first model with clear model relations.
- Chose React Query over tRPC because the project needs explicit request traces and route-handler examples for learning.
- Multi-tenancy is included because an EOR platform is naturally tenant-separated and the repository layer needs that boundary from day one.

## Stage 2 - Domain model and validation
- Built `prisma/schema.prisma` and the Zod schema files under `src/lib/validation/`.
- Modeled worker, onboarding, contract, compensation, compliance, document, audit, and background-job entities with explicit status enums.
- Added shared helpers in `src/lib/validation/common.ts` so formats do not drift across routes.

## Stage 3 - Auth, permissions, and tenant context
- Built `src/lib/auth/session.ts`, `src/lib/auth/request-context.ts`, `src/lib/auth/permissions.ts`, and `src/lib/auth/guards.ts`.
- Chose centralized auth guards over scattered role checks because the permission matrix is easier to review in one place.
- Kept tenant scoping explicit in the request context so repositories never need to guess who the request belongs to.

## Stage 4 - Repositories and services
- Built the Prisma repositories under `src/repositories/prisma/` and the service layer under `src/services/`.
- Chose a service-factory pattern so tests can swap in mocks without rewriting the route layer.
- Added audit logging and state transition guards in services because those rules are business logic, not database trivia.

## Stage 5 - API, hooks, and UI
- Built the route handlers under `src/app/api/`, the React Query hooks under `src/hooks/`, and the demo pages under `src/app/(app)/`.
- Kept the route handlers thin: authenticate, validate, delegate, and translate errors.
- Used a demo session in `src/lib/demo-session.ts` so the browser UI can exercise the API without a real auth provider.

## Stage 6 - Tests and docs
- Added focused tests for auth rejection, schema validation, invalid transitions, data isolation, compensation timing, and the background job path.
- Wrote the architecture and learning docs so a reader can trace actual file paths and function names instead of guessing the flow.

## PR Slices

### Slice 1 - Foundation and schema
Purpose: Establish the stack, domain model, and shared primitives.
Files with novel logic: `package.json`, `tsconfig.json`, `tailwind.config.ts`, `prisma/schema.prisma`, `src/lib/domain/statuses.ts`, `src/lib/domain/statusTransition.ts`, `src/lib/errors.ts`, `src/lib/validation/common.ts`
Reviewer focus:
- `prisma/schema.prisma` around the tenant-owned models and enums
- `src/lib/domain/statusTransition.ts` around the transition guard
- `src/lib/validation/common.ts` around the reusable input helpers
Junior reviewer blind spot: Approving the schema without noticing that missing `tenantId` fields would create future isolation bugs.

### Slice 2 - Auth and validation boundaries
Purpose: Lock down the request boundary before any service code runs.
Files with novel logic: `src/lib/auth/session.ts`, `src/lib/auth/request-context.ts`, `src/lib/auth/permissions.ts`, `src/lib/auth/guards.ts`, `src/lib/validation/*.ts`
Reviewer focus:
- `src/lib/auth/request-context.ts` around tenant resolution and platform overrides
- `src/lib/auth/guards.ts` around the order of permission checks
- `src/lib/validation/workerSchemas.ts` around the worker create payload
Junior reviewer blind spot: Thinking the demo headers are production auth instead of just a teaching scaffold.

### Slice 3 - Data access and service layer
Purpose: Create tenant-scoped repositories and move business rules into services.
Files with novel logic: `src/repositories/prisma/*.ts`, `src/services/*.ts`, `src/server/container.ts`
Reviewer focus:
- `src/repositories/prisma/workerRepository.ts` around the tenant filter on every query
- `src/services/contractService.ts` around onboarding-gated activation
- `src/services/jobService.ts` around job-run persistence and dedupe logic
Junior reviewer blind spot: Approving repository methods that read by `id` only because the tests still pass with fake data.

### Slice 4 - API and browser flow
Purpose: Expose the services through route handlers and React Query hooks.
Files with novel logic: `src/app/api/*/route.ts`, `src/hooks/*.ts`, `src/app/(app)/*`, `src/lib/http/client.ts`, `src/components/*`
Reviewer focus:
- `src/app/api/workers/route.ts` around auth, validation, and delegation
- `src/hooks/useWorkers.ts` around cache invalidation after mutations
- `src/app/(app)/workers/page.tsx`, `src/app/(app)/contracts/page.tsx`, and `src/app/(app)/compensation/page.tsx` around the demo actions and the browser request flow
Junior reviewer blind spot: Approving a page because it renders, without checking whether it actually exercises the backend contract correctly.

### Slice 5 - Tests and documentation
Purpose: Lock in the risky behaviors and write code-anchored learning docs.
Files with novel logic: `src/**/*.test.ts`, `docs/architecture/*.md`, `docs/learning/*.md`
Reviewer focus:
- `src/services/jobService.test.ts` around the background workflow assertions
- `docs/learning/flow-traces.md` around whether the traces match the code
- `docs/learning/testing-rationale.md` around whether the test list covers the major failure modes
Junior reviewer blind spot: Treating docs as a formality instead of verifying that they match the code paths and file names exactly.

---

## Journal claims checked against the code

The repository has one commit (`Import eor-operations-platform from Organized Desktop`), so the stages and slices describe intent, not history. Each claim was checked against the files:

| Claim | Verdict | Evidence |
| --- | --- | --- |
| Stage 2: "explicit status enums" | holds, with one exception | every workflow status is a Prisma enum except `BackgroundJobRun.status` (`schema.prisma:301`) |
| Stage 2: shared helpers prevent drift | mostly | `common.ts` is reused, but `idSchema` (line 34) is unused and every schema repeats `z.string().trim().min(8)` for ids |
| Stage 3: centralized guards | holds | all permission checks go through `assertPermission` (`guards.ts:19-31`); `assertPlatformOrTenantAdmin` is unused |
| Stage 3: "repositories never need to guess who the request belongs to" | holds for reads | the worker update path lets the body choose a new `tenantId` (ran with a fake Prisma) |
| Stage 4: service factories so tests can swap mocks | holds | the scratch suite ran 5 services with plain-object fakes |
| Stage 4: transition guards in services | holds per service | but two services change worker status without the worker table (ran) |
| Stage 5: "route handlers thin: authenticate, validate, delegate, translate errors" | holds; no authorization in routes | permission is checked in services, after validation |
| Stage 6: tests for "auth rejection" | present but ineffective | the route test mocks the service that holds the check |
| Stage 6: tests for "data isolation" | one repository read | `workerRepository.test.ts` checks `list` only |
| Slice 3 reviewer focus: "job-run persistence and dedupe logic" | partly | run is persisted; dedupe only sees `OPEN`; no failure path (both ran) |
| Slice 3 blind spot: "repository methods that read by `id` only" | relevant | no read does, but every write (`update`, `setStatus`, `updateStatus`) writes by `id` after a scoped check |
| Slice 4 focus: pages "exercise the backend contract" | partly | the pages hard-code `worker_demo_001` (`compensation/page.tsx:37`, `contracts/page.tsx:39`) with no seed to create it |

Also not mentioned in the journal: `src/lib/http/route-error.ts` does not parse (header comment at line 3 contains `*/`), which blocks every route.

## Decision log additions suggested by the review

### Where authorization runs
- Options: route-level guard before parsing; service-level guard (current); both.
- Current consequence: 400-before-403 for malformed bodies from unprivileged users, and route tests that mock services cannot see 403s.
- A reasonable choice: keep the service guard as the source of truth (it protects non-HTTP callers like the job) and add nothing to routes, but test routes against real services with fake repositories.

### Who owns worker activation
- Options: onboarding approval (current), contract activation (current), both (current), or one explicit "activate worker" command.
- Current consequence: two side doors that bypass `workerTransitions` (ran) and a compliance scan that flags every freshly approved hire until a contract is active.

### Transactions
- Options: none (current), `db.$transaction` per service method, outbox for audit.
- Current consequence: a failed audit write (for example, the `actorUserId` FK with no `User` row) returns 500 after the business row is committed.

## Slice 6 (proposed, from the review)

Purpose: make the existing design true to its own documentation.
Changes, in order:
1. Reword the comment at `route-error.ts:3`; add a smoke test that imports every route module.
2. Remove `tenantId` (and unchecked `employeeNumber`) from the worker update path; scope repository writes by `tenantId`.
3. Route worker activation through `workerTransitions`.
4. `try/finally` in the scan with a `FAILED` run status; dedupe against all non-terminal tasks.
5. Map JSON `SyntaxError` to 400.
6. Add a seed for the demo tenant, user, membership and `worker_demo_001`.

Reviewer focus: the update schema, `workerRepository.update`, and the two `setStatus("ACTIVE")` call sites.
Junior reviewer blind spot: approving a "partial" update schema without asking which fields it inherits.

**Goal:** write this slice's PR description in the journal's format. **Check:** "Files with novel logic" lists only `workerSchemas.ts`, `workerService.ts`, `workerRepository.ts`, `onboardingService.ts`, `contractService.ts`, `jobService.ts`, `route-error.ts` and a new seed; everything else is a test.
