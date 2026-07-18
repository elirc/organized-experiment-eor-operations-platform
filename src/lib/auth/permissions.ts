/*
What this file does: Centralizes role-to-permission decisions so route handlers do not scatter policy checks.
What calls it: src/lib/auth/guards.ts, route handlers, and tests.
What it calls: Domain role types only.
Junior gotcha: Checking only the tenant role and ignoring the platform role blocks support workflows or, worse, opens them too wide in ad hoc code.
*/

import type { PlatformRole, TenantRole } from "@/lib/domain/statuses";

export const permissions = [
  "worker:read",
  "worker:write",
  "onboarding:read",
  "onboarding:write",
  "onboarding:approve",
  "contract:read",
  "contract:write",
  "contract:activate",
  "compensation:read",
  "compensation:write",
  "compensation:approve",
  "compliance:read",
  "compliance:write",
  "compliance:resolve",
  "document:read",
  "document:write",
  "rule:read",
  "rule:write",
  "audit:read",
  "dashboard:read",
  "job:run"
] as const;

export type Permission = (typeof permissions)[number];

const platformRolePermissions: Record<PlatformRole, Permission[]> = {
  PLATFORM_ADMIN: [...permissions],
  SUPPORT: ["worker:read", "contract:read", "compliance:read", "document:read", "audit:read", "dashboard:read"],
  NONE: []
};

const tenantRolePermissions: Record<TenantRole, Permission[]> = {
  TENANT_ADMIN: [...permissions.filter((permission) => permission !== "job:run")],
  HR_ADMIN: [
    "worker:read",
    "worker:write",
    "onboarding:read",
    "onboarding:write",
    "onboarding:approve",
    "contract:read",
    "contract:write",
    "contract:activate",
    "compensation:read",
    "compensation:write",
    "compensation:approve",
    "document:read",
    "document:write",
    "dashboard:read"
  ],
  PAYROLL_MANAGER: [
    "worker:read",
    "contract:read",
    "contract:write",
    "contract:activate",
    "compensation:read",
    "compensation:write",
    "compensation:approve",
    "document:read",
    "dashboard:read"
  ],
  COMPLIANCE_MANAGER: [
    "worker:read",
    "onboarding:read",
    "compliance:read",
    "compliance:write",
    "compliance:resolve",
    "rule:read",
    "rule:write",
    "document:read",
    "audit:read",
    "dashboard:read",
    "job:run"
  ],
  VIEWER: ["worker:read", "onboarding:read", "contract:read", "compensation:read", "compliance:read", "document:read", "audit:read", "dashboard:read"]
};

export function hasPermission(params: {
  platformRole: PlatformRole;
  tenantRole: TenantRole | null;
  permission: Permission;
}): boolean {
  // ⚠️ SENIOR NOTE: The platform role gets first look because support/admin access is intentionally broader than tenant membership access.
  const platformPermissions = platformRolePermissions[params.platformRole];
  if (platformPermissions.includes(params.permission)) {
    return true;
  }

  if (!params.tenantRole) {
    return false;
  }

  return tenantRolePermissions[params.tenantRole].includes(params.permission);
}
