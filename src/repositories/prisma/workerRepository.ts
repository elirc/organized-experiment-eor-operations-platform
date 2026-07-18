/*
What this file does: Owns Prisma access for worker profiles and worker-level lookups.
What calls it: workerService.ts, compliance job logic, and dashboard queries.
What it calls: Prisma worker tables.
Junior gotcha: A worker lookup without tenantId makes the entire rest of the app unsafe even if the service layer is careful.
*/

import type { DbClient } from "@/lib/db/prisma";
import type { WorkerStatus } from "@/lib/domain/statuses";

export type WorkerListFilters = {
  status?: WorkerStatus;
  countryCode?: string;
  search?: string;
};

export function createWorkerRepository(db: DbClient) {
  return {
    async create(tenantId: string, data: {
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
    }) {
      return db.workerProfile.create({
        data: {
          tenantId,
          ...data,
          status: "DRAFT"
        }
      });
    },

    async update(tenantId: string, workerId: string, data: Record<string, unknown>) {
      const existing = await db.workerProfile.findFirst({
        where: {
          id: workerId,
          tenantId
        }
      });
      if (!existing) return null;
      return db.workerProfile.update({
        where: { id: workerId },
        data
      });
    },

    async findById(tenantId: string, workerId: string) {
      return db.workerProfile.findFirst({
        where: {
          id: workerId,
          tenantId
        }
      });
    },

    async findByEmail(tenantId: string, workEmail: string) {
      return db.workerProfile.findFirst({
        where: {
          tenantId,
          workEmail
        }
      });
    },

    async findByEmployeeNumber(tenantId: string, employeeNumber: string) {
      return db.workerProfile.findFirst({
        where: {
          tenantId,
          employeeNumber
        }
      });
    },

    async list(tenantId: string, filters: WorkerListFilters) {
      // ⚠️ SENIOR NOTE: This tenant filter is non-negotiable; removing it turns every downstream worker flow into a cross-tenant leak.
      return db.workerProfile.findMany({
        where: {
          tenantId,
          ...(filters.status ? { status: filters.status } : {}),
          ...(filters.countryCode ? { countryCode: filters.countryCode } : {}),
          ...(filters.search
            ? {
                OR: [
                  { firstName: { contains: filters.search, mode: "insensitive" } },
                  { lastName: { contains: filters.search, mode: "insensitive" } },
                  { employeeNumber: { contains: filters.search, mode: "insensitive" } },
                  { workEmail: { contains: filters.search, mode: "insensitive" } }
                ]
              }
            : {})
        },
        orderBy: [
          { status: "asc" },
          { lastName: "asc" },
          { firstName: "asc" }
        ],
        take: 200
      });
    },

    async setStatus(tenantId: string, workerId: string, status: WorkerStatus, extra?: Record<string, unknown>) {
      const existing = await db.workerProfile.findFirst({
        where: {
          id: workerId,
          tenantId
        }
      });
      if (!existing) return null;
      return db.workerProfile.update({
        where: { id: workerId },
        data: {
          status,
          ...extra
        }
      });
    },

    async countByStatus(tenantId: string) {
      return db.workerProfile.groupBy({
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
