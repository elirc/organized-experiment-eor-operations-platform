/*
What this file does: Fetches and creates tenant country rules.
What calls it: Compliance admin pages.
What it calls: GET/POST /api/country-rules.
Junior gotcha: Rule edits usually need a manual refresh or invalidation because they act like reference data.
*/

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { requestJson } from "@/lib/http/client";

export function useCountryRules(headers: Record<string, string>, countryCode?: string) {
  const search = countryCode ? `?countryCode=${encodeURIComponent(countryCode)}` : "";
  return useQuery({
    queryKey: ["country-rules", headers["x-tenant-id"], countryCode ?? "all"],
    queryFn: () => requestJson<{ data: unknown[] }>(`/api/country-rules${search}`, { headers })
  });
}

export function useCreateCountryRuleMutation(headers: Record<string, string>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: unknown) => requestJson<{ data: unknown }>("/api/country-rules", { method: "POST", headers, body: JSON.stringify(input) }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["country-rules", headers["x-tenant-id"]] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard", headers["x-tenant-id"]] });
    }
  });
}
