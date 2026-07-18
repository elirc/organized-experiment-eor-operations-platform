/*
What this file does: Provides the React Query client used by the app shell.
What calls it: src/app/layout.tsx and the top-level app route tree.
What it calls: React Query provider primitives.
Junior gotcha: Creating a new QueryClient on every render destroys cache continuity.
*/

"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useState } from "react";

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
