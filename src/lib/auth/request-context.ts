/*
What this file does: Builds a request context by combining identity headers with tenant selection rules.
What calls it: Route handlers and tests.
What it calls: verifySessionFromHeaders() and the auth error types.
Junior gotcha: Letting a tenant user choose an arbitrary tenantId would make every repository query unsafe.
*/

import { ForbiddenError, UnauthorizedError } from "@/lib/errors";
import { verifySessionFromHeaders } from "@/lib/auth/session";
import type { RequestContext } from "@/lib/auth/types";
import type { TenantRole } from "@/lib/domain/statuses";

type RequestHeaderLike = {
  get(name: string): string | null;
};

export function buildRequestContext(
  headers: RequestHeaderLike,
  options: { requireTenant: boolean }
): RequestContext {
  const session = verifySessionFromHeaders(headers);
  const requestedTenantId = headers.get("x-tenant-id");

  if (!options.requireTenant) {
    return { session, tenantScope: null };
  }

  if (!requestedTenantId) {
    throw new UnauthorizedError("Missing tenant selection");
  }

  // ⚠️ SENIOR NOTE: Platform overrides are intentionally limited to support/admin roles; widening this branch would be a tenant-leak risk.
  const membership = session.tenantMemberships.find((item) => item.tenantId === requestedTenantId && item.isActive);
  const platformOverride = session.platformRole === "PLATFORM_ADMIN" || session.platformRole === "SUPPORT";

  if (!membership && !platformOverride) {
    throw new ForbiddenError("You are not a member of the requested tenant");
  }

  const tenantRole: TenantRole | null = membership ? membership.tenantRole : null;
  return {
    session,
    tenantScope: {
      tenantId: requestedTenantId,
      tenantRole,
      isPlatformOverride: platformOverride && !membership
    }
  };
}
