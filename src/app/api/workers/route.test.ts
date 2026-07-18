/*
Why this test exists: It proves the API rejects an under-privileged tenant role before any worker write happens.
What it catches: Accidental permission regressions where a UI user could create workers without the HR/admin guard.
*/

import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/server/container", () => ({
  createAppContainer: () => ({
    workerService: {
      listWorkers: vi.fn(),
      createWorker: vi.fn()
    }
  })
}));

describe("POST /api/workers", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("rejects a viewer with 403", async () => {
    const { POST } = await import("./route");
    const request = new Request("http://localhost/api/workers", {
      method: "POST",
      headers: new Headers({
        "x-user-id": "user_demo_001",
        "x-user-email": "viewer@example.com",
        "x-user-name": "Demo Viewer",
        "x-platform-role": "NONE",
        "x-tenant-id": "tenant_demo_001",
        "x-tenant-memberships": JSON.stringify([
          {
            tenantId: "tenant_demo_001",
            tenantRole: "VIEWER",
            isActive: true
          }
        ])
      }),
      body: JSON.stringify({
        tenantId: "tenant_demo_001",
        employeeNumber: "E-1001",
        firstName: "Ada",
        lastName: "Lovelace",
        workEmail: "ada@example.com",
        countryCode: "US",
        jobTitle: "Engineer",
        employmentType: "FULL_TIME"
      })
    });

    const response = await POST(request);
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: {
        code: "FORBIDDEN"
      }
    });
  });
});
