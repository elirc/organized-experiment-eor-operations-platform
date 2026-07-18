/*
What this file does: Owns onboarding case creation and status transitions.
What calls it: Onboarding API routes, compliance workflows, and worker activation flows.
What it calls: Onboarding repository, worker repository, audit repository, and status guards.
Junior gotcha: Letting onboarding jump straight to COMPLETED without a REVIEW state would hide missing approvals.
*/

import { ConflictError, NotFoundError, ValidationAppError } from "@/lib/errors";
import { assertPermission, requireTenantContext } from "@/lib/auth/guards";
import type { RequestContext } from "@/lib/auth/types";
import type { createOnboardingRepository } from "@/repositories/prisma/onboardingRepository";
import type { createWorkerRepository } from "@/repositories/prisma/workerRepository";
import type { createAuditRepository } from "@/repositories/prisma/auditRepository";
import type { OnboardingStatus } from "@/lib/domain/statuses";
import { assertTransitionAllowed } from "@/lib/domain/statusTransition";

type OnboardingRepository = ReturnType<typeof createOnboardingRepository>;
type WorkerRepository = ReturnType<typeof createWorkerRepository>;
type AuditRepository = ReturnType<typeof createAuditRepository>;

const onboardingTransitions: Record<OnboardingStatus, readonly OnboardingStatus[]> = {
  NOT_STARTED: ["IN_PROGRESS", "REJECTED"],
  IN_PROGRESS: ["READY_FOR_REVIEW", "REJECTED"],
  READY_FOR_REVIEW: ["APPROVED", "REJECTED"],
  APPROVED: ["COMPLETED"],
  REJECTED: [],
  COMPLETED: []
};

export function createOnboardingService(deps: {
  onboardingRepository: OnboardingRepository;
  workerRepository: WorkerRepository;
  auditRepository: AuditRepository;
}) {
  return {
    async createOnboardingCase(
      context: RequestContext,
      input: {
        tenantId: string;
        workerId: string;
        checklist: Array<{ key: string; label: string; required: boolean }>;
        assignedTo?: string;
        notes?: string;
      }
    ) {
      assertPermission(context, "onboarding:write");
      const tenantScope = requireTenantContext(context);
      if (tenantScope.tenantId !== input.tenantId) {
        throw new ConflictError("Tenant mismatch");
      }

      const worker = await deps.workerRepository.findById(tenantScope.tenantId, input.workerId);
      if (!worker) {
        throw new NotFoundError("Worker profile not found");
      }
      if (input.checklist.length === 0) {
        throw new ValidationAppError("Onboarding requires at least one checklist item");
      }

      // ⚠️ SENIOR NOTE: The service strips tenantId here so the repository stays a pure tenant-scoped writer.
      const { tenantId: _tenantId, ...caseData } = input;
      const caseRecord = await deps.onboardingRepository.create(tenantScope.tenantId, caseData);
      await deps.auditRepository.append({
        tenantId: tenantScope.tenantId,
        actorType: "USER",
        actorUserId: context.session.userId,
        actorLabel: context.session.displayName,
        action: "onboarding.created",
        entityType: "OnboardingCase",
        entityId: caseRecord.id,
        metadata: {
          workerId: input.workerId,
          checklistCount: input.checklist.length
        }
      });
      return caseRecord;
    },

    async reviewOnboardingCase(
      context: RequestContext,
      input: {
        onboardingCaseId: string;
        nextStatus: OnboardingStatus;
        notes?: string;
      }
    ) {
      assertPermission(context, input.nextStatus === "APPROVED" ? "onboarding:approve" : "onboarding:write");
      const tenantScope = requireTenantContext(context);
      const existing = await deps.onboardingRepository.findById(tenantScope.tenantId, input.onboardingCaseId);
      if (!existing) {
        throw new NotFoundError("Onboarding case not found");
      }

      assertTransitionAllowed({
        entityName: "Onboarding case",
        current: existing.status as OnboardingStatus,
        next: input.nextStatus,
        allowedTransitions: onboardingTransitions
      });

      // ⚠️ SENIOR NOTE: Approving onboarding triggers worker activation, so this is a state change with a side effect.
      const updated = await deps.onboardingRepository.updateStatus(tenantScope.tenantId, input.onboardingCaseId, input.nextStatus, {
        notes: input.notes,
        completedAt: input.nextStatus === "COMPLETED" ? new Date() : existing.completedAt,
        startedAt: existing.startedAt ?? new Date()
      });

      if (!updated) {
        throw new NotFoundError("Onboarding case not found");
      }

      if (input.nextStatus === "APPROVED" || input.nextStatus === "COMPLETED") {
        // Worker activation is intentionally coupled here because onboarding approval is the gate into employment.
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
        action: "onboarding.status_changed",
        entityType: "OnboardingCase",
        entityId: updated.id,
        metadata: {
          previousStatus: existing.status,
          nextStatus: input.nextStatus,
          notes: input.notes ?? null
        }
      });
      return updated;
    }
  };
}
