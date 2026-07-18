/*
Why this test exists: It verifies the compliance task lifecycle refuses a blocked/waived transition without an explanation.
What it catches: Silent compliance exceptions that would be impossible to defend in an audit review.
*/

import { describe, expect, it, vi } from "vitest";
import { createComplianceService } from "./complianceService";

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

describe("complianceService.changeComplianceTaskStatus", () => {
  it("requires a reason when waiving a task", async () => {
    const complianceRepository = {
      createTask: vi.fn(),
      findTaskById: vi.fn().mockResolvedValue({
        id: "task_001",
        tenantId: "tenant_demo_001",
        status: "OPEN"
      }),
      listTasks: vi.fn(),
      updateTaskStatus: vi.fn(),
      upsertRule: vi.fn(),
      listActiveRules: vi.fn(),
      countByStatus: vi.fn()
    };
    const workerRepository = {
      findById: vi.fn(),
      findByEmail: vi.fn(),
      findByEmployeeNumber: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      setStatus: vi.fn(),
      list: vi.fn(),
      countByStatus: vi.fn()
    };
    const auditRepository = { append: vi.fn(), listByEntity: vi.fn() };
    const service = createComplianceService({
      complianceRepository: complianceRepository as never,
      workerRepository: workerRepository as never,
      auditRepository: auditRepository as never
    });

    await expect(
      service.changeComplianceTaskStatus(context as never, {
        complianceTaskId: "task_001",
        nextStatus: "WAIVED"
      })
    ).rejects.toThrow("A reason is required when blocking or waiving a task");
  });
});
