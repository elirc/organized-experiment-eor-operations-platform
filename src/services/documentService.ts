/*
What this file does: Owns document creation and document status transitions.
What calls it: Document API routes and worker/contract attachment flows.
What it calls: Document repository, worker repository, audit repository, and status guards.
Junior gotcha: Status changes on documents are often treated as bookkeeping, but they are operational control points.
*/

import { ConflictError, NotFoundError } from "@/lib/errors";
import { assertPermission, requireTenantContext } from "@/lib/auth/guards";
import type { RequestContext } from "@/lib/auth/types";
import type { createDocumentRepository } from "@/repositories/prisma/documentRepository";
import type { createWorkerRepository } from "@/repositories/prisma/workerRepository";
import type { createAuditRepository } from "@/repositories/prisma/auditRepository";
import type { DocumentStatus } from "@/lib/domain/statuses";
import { assertTransitionAllowed } from "@/lib/domain/statusTransition";

type DocumentRepository = ReturnType<typeof createDocumentRepository>;
type WorkerRepository = ReturnType<typeof createWorkerRepository>;
type AuditRepository = ReturnType<typeof createAuditRepository>;

const documentTransitions: Record<DocumentStatus, readonly DocumentStatus[]> = {
  UPLOADED: ["VERIFIED", "ARCHIVED"],
  VERIFIED: ["ARCHIVED"],
  ARCHIVED: []
};

export function createDocumentService(deps: {
  documentRepository: DocumentRepository;
  workerRepository: WorkerRepository;
  auditRepository: AuditRepository;
}) {
  return {
    async createDocument(
      context: RequestContext,
      input: {
        tenantId: string;
        workerId?: string;
        entityType: string;
        entityId: string;
        fileName: string;
        mimeType: string;
        storageKey: string;
      }
    ) {
      assertPermission(context, "document:write");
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

      // ⚠️ SENIOR NOTE: Document metadata is tenant-owned, so the service strips the request wrapper before the repository write.
      const { tenantId: _tenantId, ...documentData } = input;
      const document = await deps.documentRepository.create(tenantScope.tenantId, documentData);
      await deps.auditRepository.append({
        tenantId: tenantScope.tenantId,
        actorType: "USER",
        actorUserId: context.session.userId,
        actorLabel: context.session.displayName,
        action: "document.created",
        entityType: "Document",
        entityId: document.id,
        metadata: {
          entityType: input.entityType,
          entityId: input.entityId
        }
      });
      return document;
    },

    async changeDocumentStatus(
      context: RequestContext,
      input: {
        documentId: string;
        nextStatus: DocumentStatus;
      }
    ) {
      assertPermission(context, "document:write");
      const tenantScope = requireTenantContext(context);
      const existing = await deps.documentRepository.findById(tenantScope.tenantId, input.documentId);
      if (!existing) {
        throw new NotFoundError("Document not found");
      }

      assertTransitionAllowed({
        entityName: "Document",
        current: existing.status as DocumentStatus,
        next: input.nextStatus,
        allowedTransitions: documentTransitions
      });

      // ⚠️ SENIOR NOTE: Verification and archival timestamps are business facts, not presentation details, so they live here.
      const updated = await deps.documentRepository.updateStatus(tenantScope.tenantId, input.documentId, input.nextStatus, {
        verifiedAt: input.nextStatus === "VERIFIED" ? new Date() : existing.verifiedAt,
        archivedAt: input.nextStatus === "ARCHIVED" ? new Date() : existing.archivedAt
      });

      if (!updated) {
        throw new NotFoundError("Document not found");
      }

      await deps.auditRepository.append({
        tenantId: tenantScope.tenantId,
        actorType: "USER",
        actorUserId: context.session.userId,
        actorLabel: context.session.displayName,
        action: "document.status_changed",
        entityType: "Document",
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
