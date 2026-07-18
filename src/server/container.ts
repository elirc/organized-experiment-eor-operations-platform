/*
What this file does: Wires Prisma repositories into service factories in one central composition root.
What calls it: Route handlers and server-only tests.
What it calls: Prisma client, repositories, and service factories.
Junior gotcha: Instantiating dependencies ad hoc in each route file tends to duplicate wiring and drift in subtle ways.
*/

import { prisma, type DbClient } from "@/lib/db/prisma";
import { createAuditRepository } from "@/repositories/prisma/auditRepository";
import { createWorkerRepository } from "@/repositories/prisma/workerRepository";
import { createOnboardingRepository } from "@/repositories/prisma/onboardingRepository";
import { createContractRepository } from "@/repositories/prisma/contractRepository";
import { createCompensationRepository } from "@/repositories/prisma/compensationRepository";
import { createComplianceRepository } from "@/repositories/prisma/complianceRepository";
import { createDocumentRepository } from "@/repositories/prisma/documentRepository";
import { createBackgroundJobRepository } from "@/repositories/prisma/backgroundJobRepository";
import { createWorkerService } from "@/services/workerService";
import { createOnboardingService } from "@/services/onboardingService";
import { createContractService } from "@/services/contractService";
import { createCompensationService } from "@/services/compensationService";
import { createComplianceService } from "@/services/complianceService";
import { createDocumentService } from "@/services/documentService";
import { createDashboardService } from "@/services/dashboardService";
import { createJobService } from "@/services/jobService";

export function createAppContainer(db: DbClient = prisma) {
  // ⚠️ SENIOR NOTE: Centralizing wiring here keeps route handlers thin and makes service dependencies reviewable in one place.
  const auditRepository = createAuditRepository(db);
  const workerRepository = createWorkerRepository(db);
  const onboardingRepository = createOnboardingRepository(db);
  const contractRepository = createContractRepository(db);
  const compensationRepository = createCompensationRepository(db);
  const complianceRepository = createComplianceRepository(db);
  const documentRepository = createDocumentRepository(db);
  const backgroundJobRepository = createBackgroundJobRepository(db);

  return {
    workerService: createWorkerService({
      workerRepository,
      auditRepository
    }),
    onboardingService: createOnboardingService({
      onboardingRepository,
      workerRepository,
      auditRepository
    }),
    contractService: createContractService({
      contractRepository,
      workerRepository,
      onboardingRepository,
      auditRepository
    }),
    compensationService: createCompensationService({
      compensationRepository,
      workerRepository,
      auditRepository
    }),
    complianceService: createComplianceService({
      complianceRepository,
      workerRepository,
      auditRepository
    }),
    documentService: createDocumentService({
      documentRepository,
      workerRepository,
      auditRepository
    }),
    dashboardService: createDashboardService({
      workerRepository,
      onboardingRepository,
      contractRepository,
      compensationRepository,
      complianceRepository
    }),
    jobService: createJobService({
      backgroundJobRepository,
      workerRepository,
      onboardingRepository,
      contractRepository,
      complianceRepository,
      auditRepository
    })
  };
}
