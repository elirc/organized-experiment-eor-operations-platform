/*
What this file does: Persists audit events and loads audit timelines for tenant-scoped entities.
What calls it: Service layer audit writes, dashboard flows, and admin review endpoints.
What it calls: Prisma audit tables.
Junior gotcha: Omitting tenantId from audit queries makes cross-tenant timelines appear to belong to the wrong customer.
*/

import type { DbClient } from "@/lib/db/prisma";

export type AuditEventInput = {
  tenantId: string;
  actorType: "USER" | "SYSTEM";
  actorUserId?: string | null;
  actorLabel: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown>;
};

export function createAuditRepository(db: DbClient) {
  return {
    async append(event: AuditEventInput) {
      // tenantId stays in the write payload so every event is tied to a single tenant boundary.
      return db.auditEvent.create({
        data: {
          tenantId: event.tenantId,
          actorType: event.actorType,
          actorUserId: event.actorUserId ?? null,
          actorLabel: event.actorLabel,
          action: event.action,
          entityType: event.entityType,
          entityId: event.entityId,
          metadata: event.metadata
        }
      });
    },

    async listByEntity(tenantId: string, entityType: string, entityId: string) {
      // ⚠️ SENIOR NOTE: Forgetting tenantId here would silently merge audit trails from different customers.
      return db.auditEvent.findMany({
        where: {
          tenantId,
          entityType,
          entityId
        },
        orderBy: {
          createdAt: "desc"
        }
      });
    }
  };
}
