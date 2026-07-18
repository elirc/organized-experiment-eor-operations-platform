/*
What this file does: Owns Prisma access for contract drafts and contract lifecycle changes.
What calls it: contractService.ts and contract-related endpoints.
What it calls: Prisma contract tables.
Junior gotcha: A contract query without tenant scope is especially dangerous because payroll and legal data are high-value targets.
*/

import type { DbClient } from "@/lib/db/prisma";

export function createContractRepository(db: DbClient) {
  return {
    async create(tenantId: string, data: {
      workerId: string;
      countryCode: string;
      templateKey: string;
      currencyCode: string;
      annualSalary: number;
      effectiveDate: Date;
      clauseSummary: unknown;
    }) {
      return db.contract.create({
        data: {
          tenantId,
          ...data,
          status: "DRAFT"
        }
      });
    },

    async findById(tenantId: string, contractId: string) {
      return db.contract.findFirst({
        where: {
          id: contractId,
          tenantId
        }
      });
    },

    async listByWorkerId(tenantId: string, workerId: string) {
      return db.contract.findMany({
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
      // ⚠️ SENIOR NOTE: Contract reads are sensitive legal data and must remain tenant-scoped even when the UI only wants "all contracts."
      return db.contract.findMany({
        where: {
          tenantId
        },
        orderBy: {
          createdAt: "desc"
        },
        take: 200
      });
    },

    async updateStatus(tenantId: string, contractId: string, status: string, extra?: Record<string, unknown>) {
      const existing = await db.contract.findFirst({
        where: {
          id: contractId,
          tenantId
        }
      });
      if (!existing) return null;
      return db.contract.update({
        where: { id: contractId },
        data: {
          status,
          ...extra
        }
      });
    },

    async countByStatus(tenantId: string) {
      return db.contract.groupBy({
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
