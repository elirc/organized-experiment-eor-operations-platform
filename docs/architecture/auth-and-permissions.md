# Auth and Permissions

Session parsing starts in `src/lib/auth/session.ts` in `verifySessionFromHeaders()`. That function reads the demo headers, converts the membership JSON into a typed session object, and throws `UnauthorizedError` if identity data is missing or malformed.

Tenant selection is resolved in `src/lib/auth/request-context.ts` in `buildRequestContext()`. When a route says `requireTenant: true`, the function requires `x-tenant-id`, matches it against the active memberships, and only allows platform overrides for `PLATFORM_ADMIN` or `SUPPORT`.

Role checks are centralized in `src/lib/auth/permissions.ts` and `src/lib/auth/guards.ts`. `hasPermission()` maps `PlatformRole` and `TenantRole` to the action list, while `assertPermission()` throws `ForbiddenError` before the request reaches business logic. `requireTenantContext()` makes tenant scope a first-class value, not an optional afterthought.

Examples from the route layer:
- `src/app/api/workers/route.ts` calls `buildRequestContext()` and then `workerService.listWorkers()` or `workerService.createWorker()`.
- `src/app/api/contracts/[contractId]/route.ts` uses the same context flow before `contractService.changeContractStatus()`.
- `src/app/api/jobs/compliance-scan/route.ts` still requires tenant context even though it is a background-style workflow.

Tenant isolation is enforced twice:
- Repository methods in `src/repositories/prisma/workerRepository.ts`, `src/repositories/prisma/contractRepository.ts`, `src/repositories/prisma/complianceRepository.ts`, and the other Prisma repositories always include `tenantId` in their `where` clauses.
- Services in `src/services/workerService.ts`, `src/services/contractService.ts`, `src/services/complianceService.ts`, and related files call `requireTenantContext()` before they ask the repository to read or write.

What would need to change to add a second isolation layer:
- The session would need a real auth provider instead of demo headers.
- `buildRequestContext()` would need to read tenant membership from the auth provider and possibly an active-tenant session claim.
- Every tenant-owned Prisma query would still need the `tenantId` filter, so the repository contract would stay the same.

Senior concern:
- `src/lib/auth/request-context.ts` is the last place to stop a tenant mismatch before the repository layer sees it. If this file drifts, the rest of the code can become technically “correct” and still unsafe.
