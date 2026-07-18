/*
What this file does: Serves tenant summary metrics for the operations dashboard.
What calls it: Dashboard UI and dashboard tests.
What it calls: Auth context and dashboardService.getDashboardSummary().
Junior gotcha: Dashboard counts are just as tenant-sensitive as raw worker records.
*/

import { buildRequestContext } from "@/lib/auth/request-context";
import { routeErrorResponse } from "@/lib/http/route-error";
import { createAppContainer } from "@/server/container";

const container = createAppContainer();

export async function GET(request: Request) {
  try {
    const context = buildRequestContext(request.headers, { requireTenant: true });
    // ⚠️ SENIOR NOTE: Dashboard summaries are just as sensitive as raw rows, so the same tenant check applies.
    const summary = await container.dashboardService.getDashboardSummary(context);
    return Response.json({ data: summary });
  } catch (error) {
    return routeErrorResponse(error);
  }
}
