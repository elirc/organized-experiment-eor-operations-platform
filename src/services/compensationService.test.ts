/*
Why this test exists: It proves compensation changes cannot be applied before their effective date.
What it catches: Payroll defects where future-dated salary increases take effect too early.
*/

import { describe, expect, it, vi } from "vitest";
import { createCompensationService } from "./compensationService";

const context = {
  session: {
    userId: "user_demo_001",
    email: "payroll@example.com",
    displayName: "Demo Payroll Manager",
    platformRole: "NONE" as const,
    tenantMemberships: [
      {
        tenantId: "tenant_demo_001",
        tenantRole: "PAYROLL_MANAGER" as const,
        isActive: true
      }
    ]
  },
  tenantScope: {
    tenantId: "tenant_demo_001",
    tenantRole: "PAYROLL_MANAGER" as const,
    isPlatformOverride: false
  }
};

describe("compensationService.changeCompensationStatus", () => {
  it("rejects application before the effective date", async () => {
    const compensationRepository = {
      create: vi.fn(),
      findById: vi.fn().mockResolvedValue({
        id: "cmp_001",
        tenantId: "tenant_demo_001",
        workerId: "worker_001",
        status: "SCHEDULED",
        effectiveDate: new Date(Date.now() + 86_400_000).toISOString()
      }),
      listByWorkerId: vi.fn(),
      updateStatus: vi.fn(),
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
    const service = createCompensationService({
      compensationRepository: compensationRepository as never,
      workerRepository: workerRepository as never,
      auditRepository: auditRepository as never
    });

    await expect(
      service.changeCompensationStatus(context as never, {
        compensationChangeId: "cmp_001",
        nextStatus: "APPLIED"
      })
    ).rejects.toThrow("Compensation change cannot be applied before its effective date");
  });
});
