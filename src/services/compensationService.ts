/*
What this file does: Owns compensation-change proposal and approval workflows.
What calls it: Compensation API routes and payroll dashboard flows.
What it calls: Compensation repository, worker repository, audit repository, and status guards.
Junior gotcha: Approving a compensation change without a time gate would let future-dated salary increases apply immediately.
*/

import { ConflictError, NotFoundError, ValidationAppError } from "@/lib/errors";
import { assertPermission, requireTenantContext } from "@/lib/auth/guards";
import type { RequestContext } from "@/lib/auth/types";
import type { createCompensationRepository } from "@/repositories/prisma/compensationRepository";
import type { createWorkerRepository } from "@/repositories/prisma/workerRepository";
import type { createAuditRepository } from "@/repositories/prisma/auditRepository";
import type { CompensationChangeStatus } from "@/lib/domain/statuses";
import { assertTransitionAllowed } from "@/lib/domain/statusTransition";

type CompensationRepository = ReturnType<typeof createCompensationRepository>;
type WorkerRepository = ReturnType<typeof createWorkerRepository>;
type AuditRepository = ReturnType<typeof createAuditRepository>;

const compensationTransitions: Record<CompensationChangeStatus, readonly CompensationChangeStatus[]> = {
  PROPOSED: ["APPROVED", "REJECTED"],
  APPROVED: ["SCHEDULED"],
  SCHEDULED: ["APPLIED"],
  APPLIED: [],
  REJECTED: []
};

export function createCompensationService(deps: {
  compensationRepository: CompensationRepository;
  workerRepository: WorkerRepository;
  auditRepository: AuditRepository;
}) {
  return {
    async listCompensationChanges(context: RequestContext, workerId?: string) {
      assertPermission(context, "compensation:read");
      const tenantScope = requireTenantContext(context);
      return workerId
        ? deps.compensationRepository.listByWorkerId(tenantScope.tenantId, workerId)
        : deps.compensationRepository.list(tenantScope.tenantId);
    },

    async createCompensationChange(
      context: RequestContext,
      input: {
        tenantId: string;
        workerId: string;
        effectiveDate: Date;
        currencyCode: string;
        previousSalary: number;
        newSalary: number;
        reason: string;
      }
    ) {
      assertPermission(context, "compensation:write");
      const tenantScope = requireTenantContext(context);
      if (tenantScope.tenantId !== input.tenantId) {
        throw new ConflictError("Tenant mismatch");
      }

      const worker = await deps.workerRepository.findById(tenantScope.tenantId, input.workerId);
      if (!worker) {
        throw new NotFoundError("Worker profile not found");
      }

      // ⚠️ SENIOR NOTE: The salary payload is stripped before the repository write so tenant-only fields never reach Prisma.
      const { tenantId: _tenantId, ...changeData } = input;
      const change = await deps.compensationRepository.create(tenantScope.tenantId, changeData);
      await deps.auditRepository.append({
        tenantId: tenantScope.tenantId,
        actorType: "USER",
        actorUserId: context.session.userId,
        actorLabel: context.session.displayName,
        action: "compensation.created",
        entityType: "CompensationChange",
        entityId: change.id,
        metadata: {
          workerId: input.workerId,
          previousSalary: input.previousSalary,
          newSalary: input.newSalary
        }
      });
      return change;
    },

    async changeCompensationStatus(
      context: RequestContext,
      input: {
        compensationChangeId: string;
        nextStatus: CompensationChangeStatus;
      }
    ) {
      assertPermission(context, input.nextStatus === "APPROVED" ? "compensation:approve" : "compensation:write");
      const tenantScope = requireTenantContext(context);
      const existing = await deps.compensationRepository.findById(tenantScope.tenantId, input.compensationChangeId);
      if (!existing) {
        throw new NotFoundError("Compensation change not found");
      }

      assertTransitionAllowed({
        entityName: "Compensation change",
        current: existing.status as CompensationChangeStatus,
        next: input.nextStatus,
        allowedTransitions: compensationTransitions
      });

      if (input.nextStatus === "APPLIED" && new Date(existing.effectiveDate) > new Date()) {
        throw new ValidationAppError("Compensation change cannot be applied before its effective date");
      }

      // ⚠️ SENIOR NOTE: The effective-date check must happen here, not in the repository, because it depends on the current clock.
      const updated = await deps.compensationRepository.updateStatus(tenantScope.tenantId, input.compensationChangeId, input.nextStatus, {
        approvedBy: input.nextStatus === "APPROVED" ? context.session.userId : existing.approvedBy,
        approvedAt: input.nextStatus === "APPROVED" ? new Date() : existing.approvedAt,
        appliedAt: input.nextStatus === "APPLIED" ? new Date() : existing.appliedAt
      });

      if (!updated) {
        throw new NotFoundError("Compensation change not found");
      }

      await deps.auditRepository.append({
        tenantId: tenantScope.tenantId,
        actorType: "USER",
        actorUserId: context.session.userId,
        actorLabel: context.session.displayName,
        action: "compensation.status_changed",
        entityType: "CompensationChange",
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
