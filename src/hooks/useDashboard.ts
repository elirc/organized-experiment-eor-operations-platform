/*
What this file does: Fetches the tenant dashboard summary with React Query.
What calls it: Dashboard page components.
What it calls: GET /api/dashboard through the shared requestJson helper.
Junior gotcha: Forgetting the tenant headers in the browser would make every authenticated request fail even if the API is correct.
*/

"use client";

import { useQuery } from "@tanstack/react-query";
import { requestJson } from "@/lib/http/client";

export type DashboardCountRow = {
  status: string;
  _count: { _all: number };
};

export type DashboardSummary = {
  tenantId: string;
  workerStatuses: DashboardCountRow[];
  onboardingStatuses: DashboardCountRow[];
  contractStatuses: DashboardCountRow[];
  compensationStatuses: DashboardCountRow[];
  complianceStatuses: DashboardCountRow[];
};

export function useDashboard(headers: Record<string, string>) {
  return useQuery({
    queryKey: ["dashboard", headers["x-tenant-id"]],
    queryFn: () => requestJson<{ data: DashboardSummary }>("/api/dashboard", { headers })
  });
}
