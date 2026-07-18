/*
What this file does: Fetches one worker and exposes update/status mutations.
What calls it: Worker detail page components.
What it calls: GET and PATCH /api/workers/[workerId].
Junior gotcha: A detail page often forgets to refresh related list caches after a mutation.
*/

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { requestJson } from "@/lib/http/client";

export function useWorker(headers: Record<string, string>, workerId: string) {
  return useQuery({
    queryKey: ["worker", headers["x-tenant-id"], workerId],
    queryFn: () => requestJson<{ data: unknown }>(`/api/workers/${workerId}`, { headers })
  });
}

export function useUpdateWorkerMutation(headers: Record<string, string>, workerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: unknown) => requestJson<{ data: unknown }>(`/api/workers/${workerId}`, { method: "PATCH", headers, body: JSON.stringify(input) }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["worker", headers["x-tenant-id"], workerId] });
      await queryClient.invalidateQueries({ queryKey: ["workers", headers["x-tenant-id"]] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard", headers["x-tenant-id"]] });
    }
  });
}
