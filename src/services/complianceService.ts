/*
What this file does: Owns compliance task lifecycle, country-rule creation, and task generation helpers.
What calls it: Compliance API routes and background jobs.
What it calls: Compliance repository, worker repository, audit repository, and status guards.
Junior gotcha: Blocking or waiving a task without a reason field leaves compliance reviews impossible to defend later.
*/

import { ConflictError, NotFoundError, ValidationAppError } from "@/lib/errors";
import { assertPermission, requireTenantContext } from "@/lib/auth/guards";
import type { RequestContext } from "@/lib/auth/types";
import type { createComplianceRepository } from "@/repositories/prisma/complianceRepository";
import type { createWorkerRepository } from "@/repositories/prisma/workerRepository";
import type { createAuditRepository } from "@/repositories/prisma/auditRepository";
import type { ComplianceTaskStatus } from "@/lib/domain/statuses";
import { assertTransitionAllowed } from "@/lib/domain/statusTransition";

type ComplianceRepository = ReturnType<typeof createComplianceRepository>;
type WorkerRepository = ReturnType<typeof createWorkerRepository>;
type AuditRepository = ReturnType<typeof createAuditRepository>;

const complianceTransitions: Record<ComplianceTaskStatus, readonly ComplianceTaskStatus[]> = {
  OPEN: ["BLOCKED", "DONE", "WAIVED"],
  BLOCKED: ["OPEN", "DONE", "WAIVED"],
  DONE: [],
  WAIVED: []
};

export function createComplianceService(deps: {
  complianceRepository: ComplianceRepository;
  workerRepository: WorkerRepository;
  auditRepository: AuditRepository;
}) {
  return {
    async listComplianceTasks(
      context: RequestContext,
      filters: {
        status?: ComplianceTaskStatus;
        workerId?: string;
      } = {}
    ) {
      assertPermission(context, "compliance:read");
      const tenantScope = requireTenantContext(context);
      // ⚠️ SENIOR NOTE: Even list endpoints must remain tenant-scoped because compliance queues often expose company-wide operational context.
      return deps.complianceRepository.listTasks(tenantScope.tenantId, filters);
    },

    async listCountryRules(
      context: RequestContext,
      filters: {
        countryCode?: string;
      } = {}
    ) {
      assertPermission(context, "rule:read");
      const tenantScope = requireTenantContext(context);
      return deps.complianceRepository.listActiveRules(tenantScope.tenantId, filters.countryCode);
    },

    async createComplianceTask(
      context: RequestContext,
      input: {
        tenantId: string;
        workerId?: string;
        title: string;
        description: string;
        dueDate: Date;
        blockedReason?: string;
      }
    ) {
      assertPermission(context, "compliance:write");
      const tenantScope = requireTenantContext(context);
      if (tenantScope.tenantId !== input.tenantId) {
        throw new ConflictError("Tenant mismatch");
      }

      if (input.workerId) {
        const worker = await deps.workerRepository.findById(tenantScope.tenantId, input.workerId);
        if (!worker) {
          throw new NotFoundError("Worker profile not found");
        }
      }

      // ⚠️ SENIOR NOTE: Stripping tenantId here keeps the repository writer simple and avoids accidental cross-layer coupling.
      const { tenantId: _tenantId, ...taskData } = input;
      const task = await deps.complianceRepository.createTask(tenantScope.tenantId, taskData);
      await deps.auditRepository.append({
        tenantId: tenantScope.tenantId,
        actorType: "USER",
        actorUserId: context.session.userId,
        actorLabel: context.session.displayName,
        action: "compliance.task_created",
        entityType: "ComplianceTask",
        entityId: task.id,
        metadata: {
          workerId: input.workerId ?? null,
          title: input.title
        }
      });
      return task;
    },

    async changeComplianceTaskStatus(
      context: RequestContext,
      input: {
        complianceTaskId: string;
        nextStatus: ComplianceTaskStatus;
        reason?: string;
      }
    ) {
      assertPermission(context, input.nextStatus === "DONE" || input.nextStatus === "WAIVED" ? "compliance:resolve" : "compliance:write");
      const tenantScope = requireTenantContext(context);
      const existing = await deps.complianceRepository.findTaskById(tenantScope.tenantId, input.complianceTaskId);
      if (!existing) {
        throw new NotFoundError("Compliance task not found");
      }

      assertTransitionAllowed({
        entityName: "Compliance task",
        current: existing.status as ComplianceTaskStatus,
        next: input.nextStatus,
        allowedTransitions: complianceTransitions
      });

      if ((input.nextStatus === "BLOCKED" || input.nextStatus === "WAIVED") && !input.reason) {
        throw new ValidationAppError("A reason is required when blocking or waiving a task");
      }

      const updated = await deps.complianceRepository.updateTaskStatus(tenantScope.tenantId, input.complianceTaskId, input.nextStatus, {
        blockedReason: input.nextStatus === "BLOCKED" ? input.reason : existing.blockedReason,
        resolvedAt: input.nextStatus === "DONE" || input.nextStatus === "WAIVED" ? new Date() : existing.resolvedAt
      });

      if (!updated) {
        throw new NotFoundError("Compliance task not found");
      }

      await deps.auditRepository.append({
        tenantId: tenantScope.tenantId,
        actorType: "USER",
        actorUserId: context.session.userId,
        actorLabel: context.session.displayName,
        action: "compliance.task_status_changed",
        entityType: "ComplianceTask",
        entityId: updated.id,
        metadata: {
          previousStatus: existing.status,
          nextStatus: input.nextStatus,
          reason: input.reason ?? null
        }
      });
      return updated;
    },

    async createCountryRule(
      context: RequestContext,
      input: {
        tenantId: string;
        countryCode: string;
        ruleKey: string;
        ruleValue: Record<string, unknown>;
        effectiveFrom: Date;
        effectiveTo?: Date;
        isActive: boolean;
      }
    ) {
      assertPermission(context, "rule:write");
      const tenantScope = requireTenantContext(context);
      if (tenantScope.tenantId !== input.tenantId) {
        throw new ConflictError("Tenant mismatch");
      }

      // ⚠️ SENIOR NOTE: Country-rule creation is tenant-owned config, so the repository should only see sanitized rule payloads.
      const { tenantId: _tenantId, ...ruleData } = input;
      const rule = await deps.complianceRepository.upsertRule(tenantScope.tenantId, ruleData);
      await deps.auditRepository.append({
        tenantId: tenantScope.tenantId,
        actorType: "USER",
        actorUserId: context.session.userId,
        actorLabel: context.session.displayName,
        action: "country_rule.created",
        entityType: "CountryRule",
        entityId: rule.id,
        metadata: {
          countryCode: input.countryCode,
          ruleKey: input.ruleKey
        }
      });
      return rule;
    },

    async generateComplianceTaskForWorker(
      context: RequestContext,
      input: {
        workerId: string;
        title: string;
        description: string;
        dueDate: Date;
        blockedReason?: string;
      }
    ) {
      assertPermission(context, "compliance:write");
      const tenantScope = requireTenantContext(context);
      return deps.complianceRepository.createTask(tenantScope.tenantId, input);
    }
  };
}
