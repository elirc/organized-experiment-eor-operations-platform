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
