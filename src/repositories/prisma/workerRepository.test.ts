/*
Why this test exists: It proves the repository always scopes worker reads by tenant.
What it catches: A missing tenantId filter, which would be a cross-customer data leak in production.
*/

import { describe, expect, it, vi } from "vitest";
import { createWorkerRepository } from "./workerRepository";

describe("workerRepository.list", () => {
  it("scopes queries by tenantId", async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const db = {
      workerProfile: {
        create: vi.fn(),
        update: vi.fn(),
        findFirst: vi.fn(),
        findMany,
        groupBy: vi.fn()
      }
    };
    const repo = createWorkerRepository(db as never);

    await repo.list("tenant_a", { status: "ACTIVE" });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: "tenant_a",
          status: "ACTIVE"
        })
      })
    );
  });
});
