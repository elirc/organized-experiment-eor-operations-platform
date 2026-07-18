/*
What this file does: Owns contract draft creation and contract lifecycle transitions.
What calls it: Contract API routes and onboarding-linked worker activation flows.
What it calls: Contract repository, worker repository, onboarding repository, audit repository, and status guards.
Junior gotcha: Activating a contract without checking onboarding state would create an employment record that is legally incomplete.
*/

import { ConflictError, NotFoundError, ValidationAppError } from "@/lib/errors";
import { assertPermission, requireTenantContext } from "@/lib/auth/guards";
import type { RequestContext } from "@/lib/auth/types";
import type { createContractRepository } from "@/repositories/prisma/contractRepository";
import type { createWorkerRepository } from "@/repositories/prisma/workerRepository";
import type { createOnboardingRepository } from "@/repositories/prisma/onboardingRepository";
import type { createAuditRepository } from "@/repositories/prisma/auditRepository";
import type { ContractStatus } from "@/lib/domain/statuses";
import { assertTransitionAllowed } from "@/lib/domain/statusTransition";

type ContractRepository = ReturnType<typeof createContractRepository>;
type WorkerRepository = ReturnType<typeof createWorkerRepository>;
type OnboardingRepository = ReturnType<typeof createOnboardingRepository>;
type AuditRepository = ReturnType<typeof createAuditRepository>;

const contractTransitions: Record<ContractStatus, readonly ContractStatus[]> = {
  DRAFT: ["PENDING_SIGNATURE", "CANCELLED"],
  PENDING_SIGNATURE: ["ACTIVE", "CANCELLED"],
  ACTIVE: ["ENDED"],
  ENDED: [],
  CANCELLED: []
};

export function createContractService(deps: {
  contractRepository: ContractRepository;
  workerRepository: WorkerRepository;
  onboardingRepository: OnboardingRepository;
  auditRepository: AuditRepository;
}) {
  return {
    async listContracts(context: RequestContext, workerId?: string) {
      assertPermission(context, "contract:read");
      const tenantScope = requireTenantContext(context);
      // ⚠️ SENIOR NOTE: The optional workerId filter still stays inside the tenant boundary because legal data is tenant-owned first.
      return workerId
        ? deps.contractRepository.listByWorkerId(tenantScope.tenantId, workerId)
        : deps.contractRepository.list(tenantScope.tenantId);
    },

    async createContract(
      context: RequestContext,
      input: {
        tenantId: string;
        workerId: string;
        countryCode: string;
        templateKey: string;
        currencyCode: string;
        annualSalary: number;
        effectiveDate: Date;
        clauseSummary: string[];
      }
    ) {
      assertPermission(context, "contract:write");
      const tenantScope = requireTenantContext(context);
      if (tenantScope.tenantId !== input.tenantId) {
        throw new ConflictError("Tenant mismatch");
      }

      const worker = await deps.workerRepository.findById(tenantScope.tenantId, input.workerId);
      if (!worker) {
        throw new NotFoundError("Worker profile not found");
      }

      // ⚠️ SENIOR NOTE: The repository should never receive the raw request object because tenant routing is already decided above.
      const { tenantId: _tenantId, ...contractData } = input;
      const contract = await deps.contractRepository.create(tenantScope.tenantId, {
        ...contractData,
        clauseSummary: input.clauseSummary
      });

      await deps.auditRepository.append({
        tenantId: tenantScope.tenantId,
        actorType: "USER",
        actorUserId: context.session.userId,
        actorLabel: context.session.displayName,
        action: "contract.created",
        entityType: "Contract",
        entityId: contract.id,
        metadata: {
          workerId: input.workerId,
          countryCode: input.countryCode,
          templateKey: input.templateKey
        }
      });
      return contract;
    },

    async changeContractStatus(
      context: RequestContext,
      input: {
        contractId: string;
        nextStatus: ContractStatus;
      }
    ) {
      assertPermission(context, input.nextStatus === "ACTIVE" ? "contract:activate" : "contract:write");
      const tenantScope = requireTenantContext(context);
      const existing = await deps.contractRepository.findById(tenantScope.tenantId, input.contractId);
      if (!existing) {
        throw new NotFoundError("Contract not found");
      }

      assertTransitionAllowed({
        entityName: "Contract",
        current: existing.status as ContractStatus,
        next: input.nextStatus,
        allowedTransitions: contractTransitions
      });

      if (input.nextStatus === "ACTIVE") {
        const latestOnboarding = await deps.onboardingRepository.findByWorkerId(tenantScope.tenantId, existing.workerId);
        const eligible = latestOnboarding[0]?.status === "APPROVED" || latestOnboarding[0]?.status === "COMPLETED";
        if (!eligible) {
          throw new ValidationAppError("Contract cannot activate before onboarding is approved");
        }
      }

      // ⚠️ SENIOR NOTE: Activating a contract also flips the worker state, so the service owns the coupled side effect.
      const updated = await deps.contractRepository.updateStatus(tenantScope.tenantId, input.contractId, input.nextStatus, {
        signedAt: input.nextStatus === "ACTIVE" ? existing.signedAt ?? new Date() : existing.signedAt,
        endedAt: input.nextStatus === "ENDED" ? new Date() : existing.endedAt
      });

      if (!updated) {
        throw new NotFoundError("Contract not found");
      }

      if (input.nextStatus === "ACTIVE") {
        // Worker status changes here because contract activation is the legal go-live boundary.
        const activatedWorker = await deps.workerRepository.setStatus(tenantScope.tenantId, existing.workerId, "ACTIVE");
        if (!activatedWorker) {
          throw new NotFoundError("Worker profile not found");
        }
      }

      await deps.auditRepository.append({
        tenantId: tenantScope.tenantId,
        actorType: "USER",
        actorUserId: context.session.userId,
        actorLabel: context.session.displayName,
        action: "contract.status_changed",
        entityType: "Contract",
        entityId: updated.id,
        metadata: {
          previousStatus: existing.status,
          nextStatus: input.nextStatus
        }
      });
      return updated;
    }
  };
}
