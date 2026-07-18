/*
What this file does: Owns the compliance scan background workflow and its persisted run record.
What calls it: The job route and potentially a scheduler.
What it calls: Background job repository, worker repository, onboarding repository, contract repository, compliance repository, and audit repository.
Junior gotcha: A background job that creates tasks without dedupe checks will spam the same issue every time it runs.
*/

import { assertPermission, requireTenantContext } from "@/lib/auth/guards";
import type { RequestContext } from "@/lib/auth/types";
import type { createBackgroundJobRepository } from "@/repositories/prisma/backgroundJobRepository";
import type { createWorkerRepository } from "@/repositories/prisma/workerRepository";
import type { createOnboardingRepository } from "@/repositories/prisma/onboardingRepository";
import type { createContractRepository } from "@/repositories/prisma/contractRepository";
import type { createComplianceRepository } from "@/repositories/prisma/complianceRepository";
import type { createAuditRepository } from "@/repositories/prisma/auditRepository";

type BackgroundJobRepository = ReturnType<typeof createBackgroundJobRepository>;
type WorkerRepository = ReturnType<typeof createWorkerRepository>;
type OnboardingRepository = ReturnType<typeof createOnboardingRepository>;
type ContractRepository = ReturnType<typeof createContractRepository>;
type ComplianceRepository = ReturnType<typeof createComplianceRepository>;
type AuditRepository = ReturnType<typeof createAuditRepository>;

export function createJobService(deps: {
  backgroundJobRepository: BackgroundJobRepository;
  workerRepository: WorkerRepository;
  onboardingRepository: OnboardingRepository;
  contractRepository: ContractRepository;
  complianceRepository: ComplianceRepository;
  auditRepository: AuditRepository;
}) {
  return {
    async runComplianceScan(context: RequestContext) {
      assertPermission(context, "job:run");
      const tenantScope = requireTenantContext(context);

      // ⚠️ SENIOR NOTE: Persisting the job run before scanning is what makes retries and partial failures debuggable.
      const run = await deps.backgroundJobRepository.startRun(tenantScope.tenantId, "compliance-scan", {
        initiatedBy: context.session.userId
      });

      const workers = await deps.workerRepository.list(tenantScope.tenantId, { status: "ACTIVE" });
      let createdTasks = 0;

      for (const worker of workers) {
        const openTasks = await deps.complianceRepository.listTasks(tenantScope.tenantId, {
          workerId: worker.id,
          status: "OPEN"
        });
        const onboardingCases = await deps.onboardingRepository.findByWorkerId(tenantScope.tenantId, worker.id);
        const contracts = await deps.contractRepository.listByWorkerId(tenantScope.tenantId, worker.id);
        const approvedOnboarding = onboardingCases[0]?.status === "APPROVED" || onboardingCases[0]?.status === "COMPLETED";
        const activeContract = contracts[0]?.status === "ACTIVE";

        if (!approvedOnboarding && !openTasks.some((task) => task.title === "Onboarding approval missing")) {
          await deps.complianceRepository.createTask(tenantScope.tenantId, {
            workerId: worker.id,
            title: "Onboarding approval missing",
            description: "This worker is active without an approved onboarding case.",
            dueDate: new Date(),
            blockedReason: "Awaiting onboarding approval"
          });
          createdTasks += 1;
        }

        if (!activeContract && !openTasks.some((task) => task.title === "Active contract missing")) {
          await deps.complianceRepository.createTask(tenantScope.tenantId, {
            workerId: worker.id,
            title: "Active contract missing",
            description: "This worker is active without an active contract.",
            dueDate: new Date(),
            blockedReason: "Awaiting contract activation"
          });
          createdTasks += 1;
        }
      }

      await deps.auditRepository.append({
        tenantId: tenantScope.tenantId,
        actorType: "SYSTEM",
        actorLabel: "Compliance scan job",
        action: "job.compliance_scan.completed",
        entityType: "BackgroundJobRun",
        entityId: run.id,
        metadata: {
          scannedWorkers: workers.length,
          createdTasks
        }
      });

      await deps.backgroundJobRepository.finishRun(run.id, "SUCCEEDED", {
        scannedWorkers: workers.length,
        createdTasks
      });

      return {
        scannedWorkers: workers.length,
        createdTasks
      };
    }
  };
}
