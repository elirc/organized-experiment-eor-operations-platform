/*
What this file does: Fetches and mutates compliance tasks.
What calls it: Compliance page components.
What it calls: GET/POST/PATCH /api/compliance/tasks.
Junior gotcha: Compliance screens often need explicit cache invalidation because task state changes are frequent.
*/

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { requestJson } from "@/lib/http/client";

export function useComplianceTasks(headers: Record<string, string>, filters: Record<string, string | undefined>) {
  const search = new URLSearchParams(
    Object.entries(filters).filter(([, value]) => value !== undefined) as Array<[string, string]>
  ).toString();
  return useQuery({
    queryKey: ["compliance-tasks", headers["x-tenant-id"], filters],
    queryFn: () => requestJson<{ data: unknown[] }>(`/api/compliance/tasks${search ? `?${search}` : ""}`, { headers })
  });
}

export function useCreateComplianceTaskMutation(headers: Record<string, string>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: unknown) => requestJson<{ data: unknown }>("/api/compliance/tasks", { method: "POST", headers, body: JSON.stringify(input) }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["compliance-tasks", headers["x-tenant-id"]] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard", headers["x-tenant-id"]] });
    }
  });
}
