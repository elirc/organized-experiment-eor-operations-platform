/*
Why this test exists: It checks that onboarding cannot jump backward or sideways in the workflow.
What it catches: Invalid state transitions that would silently corrupt approval history and worker activation logic.
*/

import { describe, expect, it, vi } from "vitest";
import { createOnboardingService } from "./onboardingService";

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

describe("onboardingService.reviewOnboardingCase", () => {
  it("rejects an invalid transition", async () => {
    const onboardingRepository = {
      create: vi.fn(),
      findById: vi.fn().mockResolvedValue({
        id: "onb_001",
        tenantId: "tenant_demo_001",
        workerId: "worker_001",
        status: "APPROVED"
      }),
      findByWorkerId: vi.fn(),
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
    const service = createOnboardingService({
      onboardingRepository: onboardingRepository as never,
      workerRepository: workerRepository as never,
      auditRepository: auditRepository as never
    });

    await expect(
      service.reviewOnboardingCase(context as never, {
        onboardingCaseId: "onb_001",
        nextStatus: "NOT_STARTED"
      })
    ).rejects.toThrow("Onboarding case cannot move from APPROVED to NOT_STARTED");
  });
});
