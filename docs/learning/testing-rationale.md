# Testing Rationale

## Inventory (counted)

| File | `it(...)` cases | What it exercises | Fakes |
| --- | --- | --- | --- |
| `src/app/api/workers/route.test.ts` | 1 | route `POST` with a `VIEWER` | whole container mocked with `vi.mock` |
| `src/lib/validation/workerSchemas.test.ts` | 1 | `createWorkerInputSchema.safeParse` | none |
| `src/repositories/prisma/workerRepository.test.ts` | 1 | `list()` sends `tenantId` | fake `db.workerProfile` |
| `src/services/onboardingService.test.ts` | 1 | illegal transition | `vi.fn()` repositories |
| `src/services/contractService.test.ts` | 1 | activation gate | `vi.fn()` repositories |
| `src/services/compensationService.test.ts` | 1 | effective-date gate | `vi.fn()` repositories |
| `src/services/complianceService.test.ts` | 1 | waive needs reason | `vi.fn()` repositories |
| `src/services/jobService.test.ts` | 1 | scan creates 2 tasks, run SUCCEEDED | `vi.fn()` repositories |

Total: **8 files, 8 test cases.** `vitest.config.ts` has no `include`, so Vitest's default pattern picks up all eight; `globals: true` is set although every file imports `describe/expect/it` explicitly.

## What was run

`npm test` was **not run** (no `node_modules`; installs out of scope). Instead the six service/repository cases were **re-expressed** in a scratch `node:test` suite against the real modules, with plain-object fakes in place of `vi.fn()`, using the same inputs and asserting the same error messages: **6 of 6 pass**. The scratch suite has 17 more tests pinning down the findings (23 total, 23 pass). The schema test and the route test were not re-expressed: the first needs Zod, the second needs Zod and imports `route-error.ts`, which does not parse.

## `src/app/api/workers/route.test.ts`
This test matters because permission failures should be blocked at the route boundary, not after a write attempt. If a `VIEWER` can create workers, the rest of the app is no longer trustworthy.
More thorough production coverage would add: a success-path route test with a mocked service response, and a tenant-mismatch test for the platform/admin override path.

> **Verified problem with this test (by reading; not run: needs vitest).** The permission check is not in the route; it is the first line of `workerService.createWorker` (`src/services/workerService.ts:66`). The test replaces the entire container:
>
> ```ts
> vi.mock("@/server/container", () => ({
>   createAppContainer: () => ({
>     workerService: {
>       listWorkers: vi.fn(),
>       createWorker: vi.fn()
>     }
>   })
> }));
> ```
>
> (`route.test.ts:8-15`). `buildRequestContext` accepts the viewer (they are an active member), the body is valid for `createWorkerInputSchema`, and the mocked `createWorker` returns `undefined` without throwing, so the route would reach `Response.json({ data: worker }, { status: 201 })` (`workers/route.ts:39`). The assertion `expect(response.status).toBe(403)` (line 53) would fail. Separately, the import of `./route` fails first because `route-error.ts` does not parse. Fix options: use the real service with fake repositories (as the scratch suite does), or move an explicit permission check into the route.

## `src/lib/validation/workerSchemas.test.ts`
This test matters because malformed worker payloads are exactly the kind of thing a browser form can accidentally send under pressure. The schema is the first line of defense against bad email, country, or employment-type values.
More thorough production coverage would add: edge cases for whitespace trimming, optional fields, and the update schema.

## `src/services/onboardingService.test.ts`
This test matters because onboarding is a state machine, and illegal jumps are a silent corruption risk. If the workflow can move from `APPROVED` back to `NOT_STARTED`, downstream activation logic becomes meaningless.
More thorough production coverage would add: a happy-path transition test, a completion test, and a tenant-mismatch test.

## `src/repositories/prisma/workerRepository.test.ts`
This test matters because repository-level tenant scoping is the last meaningful backstop against cross-customer data leaks. If `tenantId` disappears from the query, the leak happens regardless of how careful the service was.
More thorough production coverage would add: equivalent scoping assertions for contract, compliance, and document repositories.

## `src/services/contractService.test.ts`
This test matters because contract activation is tied to legal readiness, not just a status enum. If activation is allowed before onboarding approval, payroll and legal records can diverge from the actual hiring process.
More thorough production coverage would add: a happy-path activation test and a cancellation path.

## `src/services/compensationService.test.ts`
This test matters because effective-date logic is the kind of detail that can quietly break payroll. Applying a change before its effective date is the sort of defect that survives code review and shows up later in finance.
More thorough production coverage would add: a successful approval-to-schedule-to-apply chain and a rejection path.

## `src/services/complianceService.test.ts`
This test matters because waived compliance items without reasons are audit failures waiting to happen. The reason field is part of the control, not a nice-to-have comment.
More thorough production coverage would add: the blocked-state flow, resolution timestamps, and rule creation validation.

## `src/services/jobService.test.ts`
This test matters because background jobs often look correct while doing nothing or repeatedly doing the same work. The test proves the job persists a run record and creates actionable follow-up tasks.
More thorough production coverage would add: a dedupe test, a retry test, and failure handling when one worker scan fails mid-run.

Note: the committed test's `listTasks` fake always returns `[]` (`jobService.test.ts:63`), so it cannot detect the dedupe gap. The scratch suite's fake honors the `status` filter and shows that `BLOCKED` copies are re-created *(ran)*. Also, `workerRepository.list` is mocked to return a worker regardless of filters, so the test does not check that the scan asks for `status: "ACTIVE"` (`jobService.ts:42`).

## Notes on the other committed tests

- **`workerSchemas.test.ts`** rejects a payload with two problems at once (`workEmail: "not-an-email"`, `countryCode: "USA"`, lines 16-17) and asserts only `success === false` (line 22). Either problem alone would satisfy it; asserting on `issues[].path` would make the intent precise. It also uses `employeeNumber: "E-1"`, which is exactly 3 characters and passes `trimmedString(3)`.
- **`workerRepository.test.ts`** checks one method of one repository. The same "`tenantId` in `where`" property holds for every read in the other seven repositories by inspection, but the **write** side (`update`, `setStatus` and each `updateStatus`) uses `where: { id }`; a test asserting the write's `where` would have flagged the update path.
- **Service tests** use `as never` to pass partial fakes (e.g. `onboardingService.test.ts:56-58`). That makes them compile even if the fake is missing a method the code path needs; a missing method would only show up as a runtime `TypeError`.

## Scratch tests that assert current (buggy) behavior

| Scratch test | Asserts | Code |
| --- | --- | --- |
| cross-tenant move | `tenantId` reaches `workerProfile.update` with `where: { id }` | `workerSchemas.ts:36-38`, `workerService.ts:133-134`, `workerRepository.ts:42-54` |
| duplicate employee number on update | two rows with `E-1` | `workerService.ts:104-149` |
| onboarding resurrects worker | `TERMINATED -> ACTIVE` | `onboardingService.ts:112-118` |
| contract resurrects worker | `TERMINATED -> ACTIVE` | `contractService.ts:134-140` |
| newest onboarding only | `[REJECTED, APPROVED]` blocks activation | `contractService.ts:117-118` |
| self-approval | creator equals `approvedBy` | `compensationService.ts:112-116` |
| tenant mismatch status | 409 | `compensationService.ts:57-59` |
| dedupe gap | 2, 0, then 2 after blocking | `jobService.ts:46-49` |
| stuck run | status stays `RUNNING` | `jobService.ts:38-94` |
| header platform admin | any tenant, `isPlatformOverride: true` | `request-context.ts:33-48` |
| swallowed role message | generic 401 message | `session.ts:24-35` |

## Gaps, ordered by risk

1. Nothing loads a route module, which is how a parse error in `route-error.ts` shipped.
2. The only route test cannot observe what it asserts (above).
3. No test covers `updateWorker`, the path with the cross-tenant write.
4. No test covers the side doors into worker `ACTIVE`.
5. No test covers `request-context.ts` or `session.ts`, though they decide tenant access.
6. No failure-path test for the job.

## Exercise ladder

1. **Junior. Goal:** make `workerSchemas.test.ts` specific. **Check:** two tests, one per bad field, each asserting the failing path (`["workEmail"]`, `["countryCode"]`). Not run (needs zod).
2. **Junior. Goal:** add a `buildRequestContext` test for an inactive membership. **Check:** expects 403 "You are not a member of the requested tenant"; the scratch suite already passes this case.
3. **Mid. Goal:** fix the route test without mocking away the rule. **Check:** build the real `createWorkerService` with fake repositories inside the `vi.mock` factory; the viewer then gets 403 and the fake `create` is never called.
4. **Mid. Goal:** test the job's dedupe honestly. **Check:** a `listTasks` fake that honors `status`, and a second run after blocking the tasks; expect 0 new tasks once the code is fixed.
5. **Senior. Goal:** add a repository-write contract test. **Check:** for every `update*`/`setStatus` method, assert the Prisma call's `where` includes `tenantId` (fails today for all of them; decide whether to change the code or accept the check-then-write pattern and test the `findFirst` instead).
6. **Senior. Goal:** decide which scratch assertions become regression tests and which get inverted. **Check:** invert the first five rows of the table above plus "stuck run" and "dedupe gap"; keep the re-expressed committed cases as-is.
