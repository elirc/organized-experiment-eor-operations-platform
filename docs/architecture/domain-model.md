# Domain Model

```mermaid
erDiagram
  Tenant ||--o{ Membership : has
  User ||--o{ Membership : joins
  Tenant ||--o{ WorkerProfile : owns
  WorkerProfile ||--o{ OnboardingCase : has
  WorkerProfile ||--o{ Contract : has
  WorkerProfile ||--o{ CompensationChange : has
  WorkerProfile ||--o{ ComplianceTask : has
  WorkerProfile ||--o{ Document : has
  Tenant ||--o{ CountryRule : owns
  Tenant ||--o{ AuditEvent : records
  Tenant ||--o{ BackgroundJobRun : records
```

Entity ownership:
- `Tenant`
  - Schema: `prisma/schema.prisma` (`model Tenant`)
  - Primary service owner: `src/services/dashboardService.ts` for tenant-scoped reporting and `src/server/container.ts` for wiring tenant-aware services
- `User` and `Membership`
  - Schema: `prisma/schema.prisma` (`model User`, `model Membership`)
  - Primary service owner: `src/lib/auth/session.ts` and `src/lib/auth/request-context.ts` for session and membership interpretation
- `WorkerProfile`
  - Schema: `prisma/schema.prisma` (`model WorkerProfile`)
  - Primary service owner: `src/services/workerService.ts`
- `OnboardingCase`
  - Schema: `prisma/schema.prisma` (`model OnboardingCase`)
  - Primary service owner: `src/services/onboardingService.ts`
- `Contract`
  - Schema: `prisma/schema.prisma` (`model Contract`)
  - Primary service owner: `src/services/contractService.ts`
- `CompensationChange`
  - Schema: `prisma/schema.prisma` (`model CompensationChange`)
  - Primary service owner: `src/services/compensationService.ts`
- `ComplianceTask`
  - Schema: `prisma/schema.prisma` (`model ComplianceTask`)
  - Primary service owner: `src/services/complianceService.ts`
- `CountryRule`
  - Schema: `prisma/schema.prisma` (`model CountryRule`)
  - Primary service owner: `src/services/complianceService.ts`
- `Document`
  - Schema: `prisma/schema.prisma` (`model Document`)
  - Primary service owner: `src/services/documentService.ts`
- `AuditEvent`
  - Schema: `prisma/schema.prisma` (`model AuditEvent`)
  - Primary service owner: `src/repositories/prisma/auditRepository.ts`
- `BackgroundJobRun`
  - Schema: `prisma/schema.prisma` (`model BackgroundJobRun`)
  - Primary service owner: `src/services/jobService.ts`

Why the model is shaped this way:
- Tenant-owned operational tables all carry `tenantId`, which makes every repository query explicitly scannable for isolation.
- Workflow entities use status enums so the service layer can enforce state transitions instead of treating state as free-form text.
- Audit and background-job tables are separate because they need different retention and retrieval patterns from operational records.

---

## What the diagram leaves out (verified in `prisma/schema.prisma`)

- **`User ||--o{ AuditEvent`** via `actorUserId` (`schema.prisma:283` and the `ActorUser` relation at line 290, `onDelete: SetNull`). This edge matters at runtime: every service writes the header's `userId` into `actorUserId`, so that id must exist as a `User` row. See "Runtime consequences" below.
- Every operational model also has a direct `Tenant` relation with `onDelete: Cascade` (e.g. `WorkerProfile` line 144, `OnboardingCase` line 168). Deleting a tenant deletes its whole history, including `AuditEvent` rows (line 289); that is a deliberate-looking choice with compliance implications.
- `ComplianceTask.countryRuleId` (line 225) is a plain string with **no relation** to `CountryRule`. Nothing in `src/` sets it.
- `Document.entityType` + `entityId` (lines 262-263) form a polymorphic pointer with no relation; `documentService.createDocument` never checks that the target exists (`documentService.ts:51-56` checks only `workerId`).
- `BackgroundJobRun.status` is a free `String` (line 301), unlike every other status column, which is an enum.

## Status vocabularies and transition maps

All status enums exist three times: Prisma enums (`schema.prisma:31-74`), `as const` arrays in `src/lib/domain/statuses.ts:8-43`, and transition maps in each service. The arrays and enums match value-for-value (compared by reading). The transition maps:

### WorkerProfile (`src/services/workerService.ts:19-24`)

```ts
const workerTransitions: Record<WorkerStatus, readonly WorkerStatus[]> = {
  DRAFT: ["ACTIVE", "TERMINATED"],
  ACTIVE: ["ON_LEAVE", "TERMINATED"],
  ON_LEAVE: ["ACTIVE", "TERMINATED"],
  TERMINATED: []
};
```

**Side doors (ran):** `onboardingService.ts:112-118` (on `APPROVED` or `COMPLETED`) and `contractService.ts:134-140` (on contract `ACTIVE`) call `workerRepository.setStatus(..., "ACTIVE")`, which does not consult this map (`workerRepository.ts:110-125`). A `TERMINATED` worker becomes `ACTIVE` again through either path. `terminationDate` (schema line 143) is never written by any code.

### OnboardingCase (`src/services/onboardingService.ts:21-28`)

```
NOT_STARTED -> IN_PROGRESS | REJECTED
IN_PROGRESS -> READY_FOR_REVIEW | REJECTED
READY_FOR_REVIEW -> APPROVED | REJECTED
APPROVED -> COMPLETED
REJECTED, COMPLETED: terminal
```

Field effects of `reviewOnboardingCase` (`onboardingService.ts:102-106`): `notes` is overwritten with the request's `notes` (when omitted, `undefined` is passed, which Prisma treats as "leave unchanged"); `startedAt` is set on the first transition of any kind, including `NOT_STARTED -> REJECTED`; `completedAt` only on `COMPLETED`.

### Contract (`src/services/contractService.ts:23-29`)

```
DRAFT -> PENDING_SIGNATURE | CANCELLED
PENDING_SIGNATURE -> ACTIVE | CANCELLED
ACTIVE -> ENDED
ENDED, CANCELLED: terminal
```

Gate (`contractService.ts:116-122`): `ACTIVE` requires that the **most recent** onboarding case (repository orders by `createdAt desc`, `onboardingRepository.ts:42-44`) is `APPROVED` or `COMPLETED`. An older approved case behind a newer rejected one does not count (ran). `signedAt` is stamped at activation (line 126), so "signed" and "activated" are the same instant in this model.

### CompensationChange (`src/services/compensationService.ts:21-27`)

```
PROPOSED -> APPROVED | REJECTED
APPROVED -> SCHEDULED
SCHEDULED -> APPLIED   (only when effectiveDate <= now, line 107)
APPLIED, REJECTED: terminal
```

What `APPLIED` does **not** do: it does not touch `Contract.annualSalary`. Applying a raise updates only the change row (`compensationService.ts:112-116`). `previousSalary` is whatever the client sends (`compensationSchemas.ts:18`) and is never compared with the contract.

### ComplianceTask (`src/services/complianceService.ts:21-26`)

```
OPEN -> BLOCKED | DONE | WAIVED
BLOCKED -> OPEN | DONE | WAIVED
DONE, WAIVED: terminal
```

`BLOCKED` and `WAIVED` need a `reason` (lines 123-125). Note the representation mismatch: tasks **created** with a `blockedReason` (by the API or by the compliance scan, `jobService.ts:56-62`) are stored with `status: "OPEN"` (`complianceRepository.ts:24`), so "has a blocked reason" and "is BLOCKED" are independent.

### Document (`src/services/documentService.ts:21-25`)

`UPLOADED -> VERIFIED | ARCHIVED`, `VERIFIED -> ARCHIVED`, `ARCHIVED` terminal.

### The shared guard

`src/lib/domain/statusTransition.ts:10-21`:

```ts
export function assertTransitionAllowed<T extends string>(params: {
  entityName: string;
  current: T;
  next: T;
  allowedTransitions: Record<T, readonly T[]>;
}) {
  const allowed = params.allowedTransitions[params.current] ?? [];
  if (!allowed.includes(params.next)) {
```

Same-state moves (`ACTIVE -> ACTIVE`) and unknown current states both throw `TransitionError` (422 `INVALID_TRANSITION`) (ran).

## Money and dates

- `Contract.annualSalary`, `CompensationChange.previousSalary/newSalary` are `Decimal(18, 2)` in Postgres, but the API coerces them with `z.coerce.number()` (`common.ts:32`), so values pass through JavaScript floating point on the way in.
- Dates use `isoDateSchema = z.coerce.date()` (`common.ts:30`). Coercion calls `new Date(value)`; in JavaScript `new Date(null)` is `1970-01-01T00:00:00.000Z`, a valid date. So a JSON `null` for `effectiveDate` would likely pass validation as the epoch and make a compensation change immediately applicable. The JavaScript half was checked with Node; the Zod half was not run (needs zod).
- `countryCodeSchema` and `currencyCodeSchema` uppercase and length-check but do not check against real ISO lists (`common.ts:18-28`).

## Uniqueness

| Rule | Database | Service |
| --- | --- | --- |
| employee number per tenant | `@@unique([tenantId, employeeNumber])` (line 153) | checked on create (`workerService.ts:72-83`), **not on update** (ran) |
| work email per tenant | none | checked on create and on email change (`workerService.ts:127-132`) |
| one membership per user per tenant | `@@unique([tenantId, userId])` (line 123) | n/a (no membership API) |
| country rule version | `@@unique([tenantId, countryCode, ruleKey, effectiveFrom])` (line 254) | none; a duplicate surfaces as a Prisma error, which becomes 500 |

`complianceRepository.upsertRule` is named "upsert" but calls `db.countryRule.create` (`complianceRepository.ts:71-85`).

## Runtime consequences of the schema (read, not run: needs Postgres)

1. **No seed.** Nothing creates `tenant_demo_001` or `user_demo_001`. Every `create` sets `tenantId`, which is a foreign key, so the first write on a fresh database fails.
2. **Audit FK after the business write.** With the tenant present but no `User` row for the header's `userId`, the business row is created and then `auditRepository.append` fails on the `actorUserId` foreign key. There is no transaction, so the response is a 500 while the worker/contract/etc. already exists.
3. **Cascade deletes audit history** with the tenant (line 289).

## Exercise ladder

1. **Junior. Goal:** find the one status column without an enum. **Check:** `BackgroundJobRun.status` (`schema.prisma:301`).
2. **Junior. Goal:** list the terminal states of each workflow. **Check:** worker `TERMINATED`; onboarding `REJECTED`, `COMPLETED`; contract `ENDED`, `CANCELLED`; compensation `APPLIED`, `REJECTED`; compliance `DONE`, `WAIVED`; document `ARCHIVED`.
3. **Mid. Goal:** close the worker side doors. **Check:** onboarding and contract services call a shared "activate worker" function that runs `assertTransitionAllowed` with `workerTransitions`; the scratch "resurrect TERMINATED" tests then reject.
4. **Mid. Goal:** decide what `APPLIED` should update. **Check:** a proposal that updates the active contract's `annualSalary` (or creates a new contract version) in the same transaction as the status change, and validates `previousSalary` against it.
5. **Senior. Goal:** make audit writes atomic with business writes. **Check:** service methods run inside `db.$transaction`, so the repository factories must accept a transaction client; `createAppContainer(db)` (`src/server/container.ts:26`) already takes `db` as a parameter, which is the seam to use.
6. **Senior. Goal:** write a seed that makes the demo usable. **Check:** it creates `Tenant tenant_demo_001`, `User user_demo_001`, a `Membership` as `TENANT_ADMIN`, and `WorkerProfile worker_demo_001` (the id the compensation and contract pages hard-code at `compensation/page.tsx:37` and `contracts/page.tsx:39`).
