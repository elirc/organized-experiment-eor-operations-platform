/*
What this file does: Provides a stable demo session used by the local UI to call the tenant-scoped API.
What calls it: Client page components and hooks.
What it calls: Nothing.
Junior gotcha: Hard-coding demo headers is fine for learning, but it should never be mistaken for production auth.
*/

export const demoHeaders = {
  "x-user-id": "user_demo_001",
  "x-user-email": "hr.admin@example.com",
  "x-user-name": "Demo HR Admin",
  "x-platform-role": "NONE",
  "x-tenant-id": "tenant_demo_001",
  "x-tenant-memberships": JSON.stringify([
    {
      tenantId: "tenant_demo_001",
      tenantRole: "TENANT_ADMIN",
      isActive: true
    }
  ])
} as const;
