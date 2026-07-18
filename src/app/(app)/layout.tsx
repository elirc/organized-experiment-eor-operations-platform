/*
What this file does: Wraps the authenticated app area in the shared shell.
What calls it: Dashboard, worker, and compliance pages.
What it calls: AppShell from src/components/layout/AppShell.tsx.
Junior gotcha: Forgetting to wrap the app routes in the shell would make the app feel like disconnected pages.
*/

import { AppShell } from "@/components/layout/AppShell";
import type { ReactNode } from "react";

export default function AppLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <AppShell>{children}</AppShell>;
}
