/*
What this file does: Owns Prisma access for compliance tasks and tenant-specific country rules.
What calls it: complianceService.ts, background jobs, and compliance dashboards.
What it calls: Prisma compliance and country-rule tables.
Junior gotcha: A country rule lookup without tenantId could cause a policy from one client to govern another client.
*/

import type { DbClient } from "@/lib/db/prisma";

export function createComplianceRepository(db: DbClient) {
  return {
    async createTask(tenantId: string, data: {
      workerId?: string;
      title: string;
      description: string;
      dueDate: Date;
      blockedReason?: string;
      countryRuleId?: string;
    }) {
      return db.complianceTask.create({
        data: {
          tenantId,
          ...data,
          status: "OPEN"
        }
      });
    },

    async findTaskById(tenantId: string, complianceTaskId: string) {
      return db.complianceTask.findFirst({
        where: {
          id: complianceTaskId,
          tenantId
        }
      });
    },

    async listTasks(tenantId: string, filters: { status?: string; workerId?: string } = {}) {
      // ⚠️ SENIOR NOTE: Compliance queues often surface tenant-wide operational context, so the tenant filter must stay here.
      return db.complianceTask.findMany({
        where: {
          tenantId,
          ...(filters.status ? { status: filters.status } : {}),
          ...(filters.workerId ? { workerId: filters.workerId } : {})
        },
        orderBy: [
          { status: "asc" },
          { dueDate: "asc" }
        ],
        take: 250
      });
    },

    async updateTaskStatus(tenantId: string, complianceTaskId: string, status: string, extra?: Record<string, unknown>) {
      const existing = await db.complianceTask.findFirst({
        where: {
          id: complianceTaskId,
          tenantId
        }
      });
      if (!existing) return null;
      return db.complianceTask.update({
        where: { id: complianceTaskId },
        data: {
          status,
          ...extra
        }
      });
    },

    async upsertRule(tenantId: string, data: {
      countryCode: string;
      ruleKey: string;
      ruleValue: unknown;
      effectiveFrom: Date;
      effectiveTo?: Date;
      isActive: boolean;
    }) {
      return db.countryRule.create({
        data: {
          tenantId,
          ...data
        }
      });
    },

    async listActiveRules(tenantId: string, countryCode?: string) {
      return db.countryRule.findMany({
        where: {
          tenantId,
          isActive: true,
          ...(countryCode ? { countryCode } : {})
        },
        orderBy: [
          { countryCode: "asc" },
          { ruleKey: "asc" },
          { effectiveFrom: "desc" }
        ]
      });
    },

    async countByStatus(tenantId: string) {
      return db.complianceTask.groupBy({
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
