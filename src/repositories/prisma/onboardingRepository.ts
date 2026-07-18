/*
What this file does: Owns Prisma access for onboarding cases and their state changes.
What calls it: onboardingService.ts and worker onboarding-related endpoints.
What it calls: Prisma onboarding tables.
Junior gotcha: Querying onboarding by workerId alone would let one tenant inspect another tenant's hiring workflow.
*/

import type { DbClient } from "@/lib/db/prisma";

export function createOnboardingRepository(db: DbClient) {
  return {
    async create(tenantId: string, data: {
      workerId: string;
      checklist: unknown;
      assignedTo?: string;
      notes?: string;
    }) {
      return db.onboardingCase.create({
        data: {
          tenantId,
          ...data,
          status: "NOT_STARTED"
        }
      });
    },

    async findById(tenantId: string, onboardingCaseId: string) {
      return db.onboardingCase.findFirst({
        where: {
          id: onboardingCaseId,
          tenantId
        }
      });
    },

    async findByWorkerId(tenantId: string, workerId: string) {
      return db.onboardingCase.findMany({
        where: {
          tenantId,
          workerId
        },
        orderBy: {
          createdAt: "desc"
        }
      });
    },

    async updateStatus(tenantId: string, onboardingCaseId: string, status: string, extra?: Record<string, unknown>) {
      const existing = await db.onboardingCase.findFirst({
        where: {
          id: onboardingCaseId,
          tenantId
        }
      });
      if (!existing) return null;
      return db.onboardingCase.update({
        where: { id: onboardingCaseId },
        data: {
          status,
          ...extra
        }
      });
    },

    async countByStatus(tenantId: string) {
      return db.onboardingCase.groupBy({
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
