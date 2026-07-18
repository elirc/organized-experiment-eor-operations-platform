/*
Why this test exists: It checks contract activation is blocked until onboarding is approved.
What it catches: Legal/workflow bugs where payroll or legal records go live before hiring is actually complete.
*/

import { describe, expect, it, vi } from "vitest";
import { createContractService } from "./contractService";

const context = {
  session: {
    userId: "user_demo_001",
    email: "hr.admin@example.com",
    displayName: "Demo HR Admin",
    platformRole: "NONE" as const,
    tenantMemberships: [
      {
        tenantId: "tenant_demo_001",
        tenantRole: "TENANT_ADMIN" as const,
        isActive: true
      }
    ]
  },
  tenantScope: {
    tenantId: "tenant_demo_001",
    tenantRole: "TENANT_ADMIN" as const,
    isPlatformOverride: false
  }
};

describe("contractService.changeContractStatus", () => {
  it("blocks activation without approved onboarding", async () => {
    const contractRepository = {
      create: vi.fn(),
      findById: vi.fn().mockResolvedValue({
        id: "con_001",
        tenantId: "tenant_demo_001",
        workerId: "worker_001",
        status: "PENDING_SIGNATURE"
      }),
      listByWorkerId: vi.fn(),
      list: vi.fn(),
      updateStatus: vi.fn(),
      countByStatus: vi.fn()
    };
    const workerRepository = {
      findById: vi.fn().mockResolvedValue({
        id: "worker_001"
      }),
      findByEmail: vi.fn(),
      findByEmployeeNumber: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      setStatus: vi.fn(),
      list: vi.fn(),
      countByStatus: vi.fn()
    };
    const onboardingRepository = {
      create: vi.fn(),
      findById: vi.fn(),
      findByWorkerId: vi.fn().mockResolvedValue([]),
      updateStatus: vi.fn(),
      countByStatus: vi.fn()
    };
    const auditRepository = { append: vi.fn(), listByEntity: vi.fn() };
    const service = createContractService({
      contractRepository: contractRepository as never,
      workerRepository: workerRepository as never,
      onboardingRepository: onboardingRepository as never,
      auditRepository: auditRepository as never
    });

    await expect(
      service.changeContractStatus(context as never, {
        contractId: "con_001",
        nextStatus: "ACTIVE"
      })
    ).rejects.toThrow("Contract cannot activate before onboarding is approved");
  });
});
