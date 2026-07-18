/*
What this file does: Renders the dashboard view backed by the dashboard React Query hook.
What calls it: App shell navigation and browser route entry.
What it calls: useDashboard() and the demo session headers.
Junior gotcha: A dashboard page is often the first place a stale cache bug becomes visible after mutations.
*/

"use client";

import { demoHeaders } from "@/lib/demo-session";
import { useDashboard } from "@/hooks/useDashboard";

export default function DashboardPage() {
  const dashboard = useDashboard(demoHeaders);

  return (
    <div className="space-y-6">
      <header className="rounded-[2rem] bg-ink-900 px-8 py-8 text-white shadow-card">
        <p className="text-xs uppercase tracking-[0.35em] text-ink-300">Tenant dashboard</p>
        <h1 className="mt-3 text-4xl">Operations overview</h1>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-ink-200">
          The summary here comes from tenant-scoped repository counts, so it should stay trustworthy even as the data grows.
        </p>
      </header>
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[
          ["Workers", dashboard.data?.data.workerStatuses],
          ["Onboarding", dashboard.data?.data.onboardingStatuses],
          ["Contracts", dashboard.data?.data.contractStatuses],
          ["Compensation", dashboard.data?.data.compensationStatuses],
          ["Compliance", dashboard.data?.data.complianceStatuses]
        ].map(([label, value]) => (
          <article key={label as string} className="rounded-3xl border border-white/80 bg-white p-5 shadow-card">
            <h2 className="text-sm font-semibold uppercase tracking-[0.3em] text-ink-500">{label}</h2>
            <pre className="mt-4 overflow-auto rounded-2xl bg-ink-50 p-4 text-xs text-ink-700">
              {JSON.stringify(value, null, 2)}
            </pre>
          </article>
        ))}
      </section>
    </div>
  );
}
