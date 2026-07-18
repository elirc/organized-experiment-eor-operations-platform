/*
What this file does: Fetches the worker list and exposes worker mutations for the UI.
What calls it: Workers page and worker detail page components.
What it calls: GET /api/workers and POST /api/workers.
Junior gotcha: Building mutations directly in the component would make cache invalidation easy to forget.
*/

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { requestJson } from "@/lib/http/client";

export function useWorkers(headers: Record<string, string>, query: Record<string, string | undefined>) {
  const search = new URLSearchParams(
    Object.entries(query).filter(([, value]) => value !== undefined) as Array<[string, string]>
  ).toString();
  return useQuery({
    queryKey: ["workers", headers["x-tenant-id"], query],
    queryFn: () => requestJson<{ data: unknown[] }>(`/api/workers${search ? `?${search}` : ""}`, { headers })
  });
}

export function useCreateWorkerMutation(headers: Record<string, string>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: unknown) => requestJson<{ data: unknown }>("/api/workers", { method: "POST", headers, body: JSON.stringify(input) }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workers", headers["x-tenant-id"]] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard", headers["x-tenant-id"]] });
    }
  });
}
