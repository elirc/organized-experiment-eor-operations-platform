/*
What this file does: Triggers the compliance scan background workflow for the current tenant.
What calls it: Admin-only job controls and job tests.
What it calls: Auth context and jobService.runComplianceScan().
Junior gotcha: Background operations need the same tenant guardrails as interactive requests.
*/

import { buildRequestContext } from "@/lib/auth/request-context";
import { routeErrorResponse } from "@/lib/http/route-error";
import { createAppContainer } from "@/server/container";

const container = createAppContainer();

export async function POST(request: Request) {
  try {
    const context = buildRequestContext(request.headers, { requireTenant: true });
    // ⚠️ SENIOR NOTE: Even a job trigger needs tenant context because the scan writes tenant-owned tasks.
    const result = await container.jobService.runComplianceScan(context);
    return Response.json({ data: result }, { status: 202 });
  } catch (error) {
    return routeErrorResponse(error);
  }
}
