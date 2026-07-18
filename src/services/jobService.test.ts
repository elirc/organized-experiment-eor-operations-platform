/*
Why this test exists: It proves the compliance scan job creates missing tasks for active workers.
What it catches: Background-workflow regressions where scanning runs but fails to persist the operational follow-up work.
*/

import { describe, expect, it, vi } from "vitest";
import { createJobService } from "./jobService";

const context = {
  session: {
    userId: "user_demo_001",
    email: "compliance@example.com",
    displayName: "Demo Compliance Manager",
    platformRole: "NONE" as const,
    tenantMemberships: [
      {
        tenantId: "tenant_demo_001",
        tenantRole: "COMPLIANCE_MANAGER" as const,
        isActive: true
      }
    ]
  },
  tenantScope: {
    tenantId: "tenant_demo_001",
    tenantRole: "COMPLIANCE_MANAGER" as const,
    isPlatformOverride: false
  }
};

describe("jobService.runComplianceScan", () => {
  it("creates follow-up tasks for active workers", async () => {
    const startRun = vi.fn().mockResolvedValue({ id: "run_001" });
    const finishRun = vi.fn();
    const backgroundJobRepository = { startRun, finishRun };
    const workerRepository = {
      list: vi.fn().mockResolvedValue([
        { id: "worker_001", countryCode: "US" }
      ]),
      findById: vi.fn(),
      findByEmail: vi.fn(),
      findByEmployeeNumber: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      setStatus: vi.fn(),
      countByStatus: vi.fn()
    };
    const onboardingRepository = {
      findByWorkerId: vi.fn().mockResolvedValue([]),
      create: vi.fn(),
      findById: vi.fn(),
      updateStatus: vi.fn(),
      countByStatus: vi.fn()
    };
    const contractRepository = {
      listByWorkerId: vi.fn().mockResolvedValue([]),
      create: vi.fn(),
      findById: vi.fn(),
      list: vi.fn(),
      updateStatus: vi.fn(),
      countByStatus: vi.fn()
    };
    const complianceRepository = {
      listTasks: vi.fn().mockResolvedValue([]),
      createTask: vi.fn().mockResolvedValue({ id: "task_001" }),
      findTaskById: vi.fn(),
      updateTaskStatus: vi.fn(),
      upsertRule: vi.fn(),
      listActiveRules: vi.fn(),
      countByStatus: vi.fn()
    };
    const auditRepository = { append: vi.fn(), listByEntity: vi.fn() };
    const service = createJobService({
      backgroundJobRepository: backgroundJobRepository as never,
      workerRepository: workerRepository as never,
      onboardingRepository: onboardingRepository as never,
      contractRepository: contractRepository as never,
      complianceRepository: complianceRepository as never,
      auditRepository: auditRepository as never
    });

    const result = await service.runComplianceScan(context as never);

    expect(result.createdTasks).toBe(2);
    expect(startRun).toHaveBeenCalledWith("tenant_demo_001", "compliance-scan", {
      initiatedBy: "user_demo_001"
    });
    expect(finishRun).toHaveBeenCalledWith("run_001", "SUCCEEDED", {
      scannedWorkers: 1,
      createdTasks: 2
    });
  });
});
