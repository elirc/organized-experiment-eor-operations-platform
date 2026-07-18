/*
What this file does: Records async job executions so operational workflows are observable.
What calls it: job services and scheduled/background route handlers.
What it calls: Prisma background job table.
Junior gotcha: Background work without a persisted run record becomes impossible to debug when it fails partially.
*/

import type { DbClient } from "@/lib/db/prisma";

export function createBackgroundJobRepository(db: DbClient) {
  return {
    async startRun(tenantId: string, jobKey: string, summary: Record<string, unknown>) {
      return db.backgroundJobRun.create({
        data: {
          tenantId,
          jobKey,
          status: "RUNNING",
          startedAt: new Date(),
          summary
        }
      });
    },

    async finishRun(runId: string, status: string, summary: Record<string, unknown>) {
      return db.backgroundJobRun.update({
        where: { id: runId },
        data: {
          status,
          finishedAt: new Date(),
          summary
        }
      });
    }
  };
}
