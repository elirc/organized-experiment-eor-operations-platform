/*
What this file does: Fetches and mutates contract records for a worker.
What calls it: Contract pages and worker detail components.
What it calls: GET/POST/PATCH /api/contracts.
Junior gotcha: Contracts are highly stateful, so cache invalidation after status changes matters a lot.
*/

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { requestJson } from "@/lib/http/client";

export function useContracts(headers: Record<string, string>, workerId?: string) {
  const search = workerId ? `?workerId=${encodeURIComponent(workerId)}` : "";
  return useQuery({
    queryKey: ["contracts", headers["x-tenant-id"], workerId ?? "all"],
    queryFn: () => requestJson<{ data: unknown[] }>(`/api/contracts${search}`, { headers })
  });
}

export function useCreateContractMutation(headers: Record<string, string>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: unknown) => requestJson<{ data: unknown }>("/api/contracts", { method: "POST", headers, body: JSON.stringify(input) }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["contracts", headers["x-tenant-id"]] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard", headers["x-tenant-id"]] });
    }
  });
}

export function useContractStatusMutation(headers: Record<string, string>, contractId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (nextStatus: "PENDING_SIGNATURE" | "ACTIVE" | "ENDED" | "CANCELLED") =>
      requestJson<{ data: unknown }>(`/api/contracts/${contractId}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ nextStatus })
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["contracts", headers["x-tenant-id"]] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard", headers["x-tenant-id"]] });
    }
  });
}
