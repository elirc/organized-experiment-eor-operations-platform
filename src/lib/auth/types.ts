/*
What this file does: Defines the session and request-context types that flow through auth, services, and repositories.
What calls it: Auth helpers, route handlers, service factories, and tests.
What it calls: Domain role types from src/lib/domain/statuses.ts.
Junior gotcha: Mixing platform and tenant authority into one field makes later permission checks ambiguous.
*/

import type { PlatformRole, TenantRole } from "@/lib/domain/statuses";

export type SessionUser = {
  userId: string;
  email: string;
  displayName: string;
  platformRole: PlatformRole;
  tenantMemberships: Array<{
    tenantId: string;
    tenantRole: TenantRole;
    isActive: boolean;
  }>;
};

export type TenantScope = {
  tenantId: string;
  tenantRole: TenantRole | null;
  isPlatformOverride: boolean;
};

export type RequestContext = {
  session: SessionUser;
  tenantScope: TenantScope | null;
};
