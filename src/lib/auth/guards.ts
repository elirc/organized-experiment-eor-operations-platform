/*
What this file does: Turns session and tenant context into explicit authorization checks.
What calls it: Route handlers and service entry points.
What it calls: hasPermission() and the typed auth errors.
Junior gotcha: Performing permission checks after the data fetch means a forbidden user may still leak timing or record counts.
*/

import { ForbiddenError, UnauthorizedError } from "@/lib/errors";
import { hasPermission, type Permission } from "@/lib/auth/permissions";
import type { RequestContext } from "@/lib/auth/types";

export function requireTenantContext(context: RequestContext) {
  if (!context.tenantScope) {
    throw new UnauthorizedError("Tenant context is required");
  }
  return context.tenantScope;
}

export function assertPermission(context: RequestContext, permission: Permission) {
  // ⚠️ SENIOR NOTE: This guard must stay before any repository call so a forbidden request never reaches data access.
  const tenantRole = context.tenantScope?.tenantRole ?? null;
  const allowed = hasPermission({
    platformRole: context.session.platformRole,
    tenantRole,
    permission
  });

  if (!allowed) {
    throw new ForbiddenError(`Missing permission: ${permission}`);
  }
}

export function assertPlatformOrTenantAdmin(context: RequestContext) {
  const tenantRole = context.tenantScope?.tenantRole ?? null;
  if (context.session.platformRole === "PLATFORM_ADMIN" || tenantRole === "TENANT_ADMIN") {
    return;
  }

  throw new ForbiddenError("Administrative access required");
}
