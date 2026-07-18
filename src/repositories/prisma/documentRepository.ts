/*
What this file does: Owns Prisma access for tenant documents and entity-linked files.
What calls it: documentService.ts and document-related endpoints.
What it calls: Prisma document tables.
Junior gotcha: A document lookup by entityId alone can leak attachment metadata from a sibling tenant.
*/

import type { DbClient } from "@/lib/db/prisma";

export function createDocumentRepository(db: DbClient) {
  return {
    async create(tenantId: string, data: {
      workerId?: string;
      entityType: string;
      entityId: string;
      fileName: string;
      mimeType: string;
      storageKey: string;
    }) {
      return db.document.create({
        data: {
          tenantId,
          ...data,
          status: "UPLOADED"
        }
      });
    },

    async findById(tenantId: string, documentId: string) {
      return db.document.findFirst({
        where: {
          id: documentId,
          tenantId
        }
      });
    },

    async listByEntity(tenantId: string, entityType: string, entityId: string) {
      return db.document.findMany({
        where: {
          tenantId,
          entityType,
          entityId
        },
        orderBy: {
          createdAt: "desc"
        }
      });
    },

    async updateStatus(tenantId: string, documentId: string, status: string, extra?: Record<string, unknown>) {
      const existing = await db.document.findFirst({
        where: {
          id: documentId,
          tenantId
        }
      });
      if (!existing) return null;
      return db.document.update({
        where: { id: documentId },
        data: {
          status,
          ...extra
        }
      });
    }
  };
}
