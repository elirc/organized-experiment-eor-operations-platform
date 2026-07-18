/*
What this file does: Fetches compensation changes and exposes the create mutation for the UI.
What calls it: Compensation page components.
What it calls: GET/POST /api/compensation.
Junior gotcha: Salary workflows are approval-heavy, so the mutation cache should be invalidated after every successful write.
*/

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { requestJson } from "@/lib/http/client";

export function useCompensationChanges(headers: Record<string, string>, workerId?: string) {
  const search = workerId ? `?workerId=${encodeURIComponent(workerId)}` : "";
  return useQuery({
    queryKey: ["compensation", headers["x-tenant-id"], workerId ?? "all"],
    queryFn: () => requestJson<{ data: unknown[] }>(`/api/compensation${search}`, { headers })
  });
}

export function useCreateCompensationMutation(headers: Record<string, string>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: unknown) => requestJson<{ data: unknown }>("/api/compensation", { method: "POST", headers, body: JSON.stringify(input) }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["compensation", headers["x-tenant-id"]] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard", headers["x-tenant-id"]] });
    }
  });
}
