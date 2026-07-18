/*
What this file does: Owns Prisma access for compensation change requests and approvals.
What calls it: compensationService.ts and payroll workflows.
What it calls: Prisma compensation tables.
Junior gotcha: Forgetting tenantId on approval lookups can leak salary information across customers.
*/

import type { DbClient } from "@/lib/db/prisma";

export function createCompensationRepository(db: DbClient) {
  return {
    async create(tenantId: string, data: {
      workerId: string;
      effectiveDate: Date;
      currencyCode: string;
      previousSalary: number;
      newSalary: number;
      reason: string;
    }) {
      return db.compensationChange.create({
        data: {
          tenantId,
          ...data,
          status: "PROPOSED"
        }
      });
    },

    async findById(tenantId: string, compensationChangeId: string) {
      return db.compensationChange.findFirst({
        where: {
          id: compensationChangeId,
          tenantId
        }
      });
    },

    async listByWorkerId(tenantId: string, workerId: string) {
      return db.compensationChange.findMany({
        where: {
          tenantId,
          workerId
        },
        orderBy: {
          createdAt: "desc"
        }
      });
    },

    async list(tenantId: string) {
      return db.compensationChange.findMany({
        where: {
          tenantId
        },
        orderBy: {
          createdAt: "desc"
        },
        take: 200
      });
    },

    async updateStatus(tenantId: string, compensationChangeId: string, status: string, extra?: Record<string, unknown>) {
      const existing = await db.compensationChange.findFirst({
        where: {
          id: compensationChangeId,
          tenantId
        }
      });
      if (!existing) return null;
      return db.compensationChange.update({
        where: { id: compensationChangeId },
        data: {
          status,
          ...extra
        }
      });
    },

    async countByStatus(tenantId: string) {
      return db.compensationChange.groupBy({
        by: ["status"],
        where: {
          tenantId
        },
        _count: {
          _all: true
        }
      });
    }
  };
}
