/*
What this file does: Parses the request into a session-like object for the learning project.
What calls it: src/lib/auth/request-context.ts and auth tests.
What it calls: Domain role vocabularies and the UnauthorizedError when the request is missing identity headers.
Junior gotcha: Treating headers as optional here would let anonymous requests reach tenant-scoped business logic.
*/

import { UnauthorizedError } from "@/lib/errors";
import type { SessionUser } from "@/lib/auth/types";
import { platformRoles, tenantRoles, type PlatformRole, type TenantRole } from "@/lib/domain/statuses";

type RequestHeaderLike = {
  get(name: string): string | null;
};

function parseTenantMemberships(raw: string | null): SessionUser["tenantMemberships"] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as Array<{
      tenantId: string;
      tenantRole: TenantRole;
      isActive?: boolean;
    }>;
    return parsed.map((membership) => {
      if (!tenantRoles.includes(membership.tenantRole)) {
        throw new UnauthorizedError("Invalid tenant role in session header");
      }
      return {
        tenantId: membership.tenantId,
        tenantRole: membership.tenantRole,
        isActive: membership.isActive ?? true
      };
    });
  } catch {
    throw new UnauthorizedError("Invalid tenant membership session header");
  }
}

export function verifySessionFromHeaders(headers: RequestHeaderLike): SessionUser {
  const userId = headers.get("x-user-id");
  const email = headers.get("x-user-email");
  const displayName = headers.get("x-user-name");
  const platformRole = headers.get("x-platform-role") as PlatformRole | null;
  // ⚠️ SENIOR NOTE: This parser is only safe because the demo headers are controlled in the learning UI; production auth must not trust raw headers.
  if (!userId || !email || !displayName || !platformRole || !platformRoles.includes(platformRole)) {
    throw new UnauthorizedError("Missing session headers");
  }

  return {
    userId,
    email,
    displayName,
    platformRole,
    tenantMemberships: parseTenantMemberships(headers.get("x-tenant-memberships"))
  };
}
