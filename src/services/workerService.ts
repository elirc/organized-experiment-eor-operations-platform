/*
What this file does: Owns worker-profile business logic, including tenant checks, duplicate prevention, and status changes.
What calls it: Worker API routes and dashboard/job flows.
What it calls: Worker repository, audit repository, and auth guards.
Junior gotcha: Pushing the duplicate-email check into the UI would leave the database as the first line of defense.
*/

import { ConflictError, NotFoundError } from "@/lib/errors";
import { assertPermission, requireTenantContext } from "@/lib/auth/guards";
import type { RequestContext } from "@/lib/auth/types";
import type { createWorkerRepository } from "@/repositories/prisma/workerRepository";
import type { createAuditRepository } from "@/repositories/prisma/auditRepository";
import type { WorkerStatus } from "@/lib/domain/statuses";
import { assertTransitionAllowed } from "@/lib/domain/statusTransition";

type WorkerRepository = ReturnType<typeof createWorkerRepository>;
type AuditRepository = ReturnType<typeof createAuditRepository>;

const workerTransitions: Record<WorkerStatus, readonly WorkerStatus[]> = {
  DRAFT: ["ACTIVE", "TERMINATED"],
  ACTIVE: ["ON_LEAVE", "TERMINATED"],
  ON_LEAVE: ["ACTIVE", "TERMINATED"],
  TERMINATED: []
};

export function createWorkerService(deps: {
  workerRepository: WorkerRepository;
  auditRepository: AuditRepository;
}) {
  return {
    async listWorkers(context: RequestContext, filters: { status?: WorkerStatus; countryCode?: string; search?: string }) {
      assertPermission(context, "worker:read");
      const tenantScope = requireTenantContext(context);
      // ⚠️ SENIOR NOTE: Every worker read must flow through this tenant-aware service so the repository never sees a raw cross-tenant request.
      return deps.workerRepository.list(tenantScope.tenantId, filters);
    },

    async getWorker(context: RequestContext, workerId: string) {
      assertPermission(context, "worker:read");
      const tenantScope = requireTenantContext(context);
      const worker = await deps.workerRepository.findById(tenantScope.tenantId, workerId);
      if (!worker) {
        throw new NotFoundError("Worker profile not found");
      }
      return worker;
    },

    async createWorker(
      context: RequestContext,
      input: {
        tenantId: string;
        employeeNumber: string;
        firstName: string;
        lastName: string;
        preferredName?: string;
        workEmail: string;
        countryCode: string;
        region?: string;
        city?: string;
        jobTitle: string;
        department?: string;
        employmentType: string;
        startDate?: Date;
      }
    ) {
      assertPermission(context, "worker:write");
      const tenantScope = requireTenantContext(context);
      if (tenantScope.tenantId !== input.tenantId) {
        throw new ConflictError("Tenant mismatch");
      }

      const [existingByEmail, existingByEmployeeNumber] = await Promise.all([
        deps.workerRepository.findByEmail(tenantScope.tenantId, input.workEmail),
        deps.workerRepository.findByEmployeeNumber(tenantScope.tenantId, input.employeeNumber)
      ]);

      if (existingByEmail) {
        throw new ConflictError("A worker with this email already exists");
      }

      if (existingByEmployeeNumber) {
        throw new ConflictError("A worker with this employee number already exists");
      }

      // ⚠️ SENIOR NOTE: Strip tenant-only fields before the repository write or Prisma will see request payloads it should never accept.
      const { tenantId: _tenantId, ...workerData } = input;
      const worker = await deps.workerRepository.create(tenantScope.tenantId, workerData);
      await deps.auditRepository.append({
        tenantId: tenantScope.tenantId,
        actorType: "USER",
        actorUserId: context.session.userId,
        actorLabel: context.session.displayName,
        action: "worker.created",
        entityType: "WorkerProfile",
        entityId: worker.id,
        metadata: {
          employeeNumber: worker.employeeNumber,
          countryCode: worker.countryCode
        }
      });
      return worker;
    },

    async updateWorker(
      context: RequestContext,
      input: {
        workerId: string;
        firstName?: string;
        lastName?: string;
        preferredName?: string;
        workEmail?: string;
        countryCode?: string;
        region?: string;
        city?: string;
        jobTitle?: string;
        department?: string;
        employmentType?: string;
        startDate?: Date;
      }
    ) {
      assertPermission(context, "worker:write");
      const tenantScope = requireTenantContext(context);
      const existing = await deps.workerRepository.findById(tenantScope.tenantId, input.workerId);
      if (!existing) {
        throw new NotFoundError("Worker profile not found");
      }
      if (input.workEmail && input.workEmail !== existing.workEmail) {
        const duplicate = await deps.workerRepository.findByEmail(tenantScope.tenantId, input.workEmail);
        if (duplicate) {
          throw new ConflictError("A worker with this email already exists");
        }
      }
      const { workerId, ...changes } = input;
      const worker = await deps.workerRepository.update(tenantScope.tenantId, workerId, changes);
      if (!worker) {
        throw new NotFoundError("Worker profile not found");
      }
      await deps.auditRepository.append({
        tenantId: tenantScope.tenantId,
        actorType: "USER",
        actorUserId: context.session.userId,
        actorLabel: context.session.displayName,
        action: "worker.updated",
        entityType: "WorkerProfile",
        entityId: worker.id,
        metadata: input
      });
      return worker;
    },

    async changeWorkerStatus(context: RequestContext, workerId: string, nextStatus: WorkerStatus) {
      assertPermission(context, "worker:write");
      const tenantScope = requireTenantContext(context);
      const existing = await deps.workerRepository.findById(tenantScope.tenantId, workerId);
      if (!existing) {
        throw new NotFoundError("Worker profile not found");
      }
      assertTransitionAllowed({
        entityName: "Worker profile",
        current: existing.status as WorkerStatus,
        next: nextStatus,
        allowedTransitions: workerTransitions
      });

      const worker = await deps.workerRepository.setStatus(tenantScope.tenantId, workerId, nextStatus);
      if (!worker) {
        throw new NotFoundError("Worker profile not found");
      }
      await deps.auditRepository.append({
        tenantId: tenantScope.tenantId,
        actorType: "USER",
        actorUserId: context.session.userId,
        actorLabel: context.session.displayName,
        action: "worker.status_changed",
        entityType: "WorkerProfile",
        entityId: worker.id,
        metadata: {
          previousStatus: existing.status,
          nextStatus
        }
      });
      return worker;
    }
  };
}
