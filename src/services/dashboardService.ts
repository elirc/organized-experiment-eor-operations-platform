/*
What this file does: Aggregates operational metrics for the tenant dashboard.
What calls it: Dashboard routes and dashboard page hooks.
What it calls: Worker, onboarding, contract, compensation, and compliance repositories.
Junior gotcha: Pulling dashboard counts from multiple query paths without a tenant filter is an easy way to leak cross-tenant business data.
*/

import { assertPermission, requireTenantContext } from "@/lib/auth/guards";
import type { RequestContext } from "@/lib/auth/types";
import type { createWorkerRepository } from "@/repositories/prisma/workerRepository";
import type { createOnboardingRepository } from "@/repositories/prisma/onboardingRepository";
import type { createContractRepository } from "@/repositories/prisma/contractRepository";
import type { createCompensationRepository } from "@/repositories/prisma/compensationRepository";
import type { createComplianceRepository } from "@/repositories/prisma/complianceRepository";

type WorkerRepository = ReturnType<typeof createWorkerRepository>;
type OnboardingRepository = ReturnType<typeof createOnboardingRepository>;
type ContractRepository = ReturnType<typeof createContractRepository>;
type CompensationRepository = ReturnType<typeof createCompensationRepository>;
type ComplianceRepository = ReturnType<typeof createComplianceRepository>;

export function createDashboardService(deps: {
  workerRepository: WorkerRepository;
  onboardingRepository: OnboardingRepository;
  contractRepository: ContractRepository;
  compensationRepository: CompensationRepository;
  complianceRepository: ComplianceRepository;
}) {
  return {
    async getDashboardSummary(context: RequestContext) {
      assertPermission(context, "dashboard:read");
      const tenantScope = requireTenantContext(context);
      // ⚠️ SENIOR NOTE: These counts are intentionally fetched in parallel, but each repository still scopes by tenantId.
      const [workerStatuses, onboardingStatuses, contractStatuses, compensationStatuses, complianceStatuses] = await Promise.all([
        deps.workerRepository.countByStatus(tenantScope.tenantId),
        deps.onboardingRepository.countByStatus(tenantScope.tenantId),
        deps.contractRepository.countByStatus(tenantScope.tenantId),
        deps.compensationRepository.countByStatus(tenantScope.tenantId),
        deps.complianceRepository.countByStatus(tenantScope.tenantId)
      ]);

      return {
        tenantId: tenantScope.tenantId,
        workerStatuses,
        onboardingStatuses,
        contractStatuses,
        compensationStatuses,
        complianceStatuses
      };
    }
  };
}
