/*
What this file does: Shows compensation changes and a demo create button.
What calls it: App shell navigation.
What it calls: useCompensationChanges() and useCreateCompensationMutation().
Junior gotcha: This page makes the effective-date rules easy to exercise in the browser, which is useful for learning and review.
*/

"use client";

import { demoHeaders } from "@/lib/demo-session";
import { useCompensationChanges, useCreateCompensationMutation } from "@/hooks/useCompensation";

export default function CompensationPage() {
  const changes = useCompensationChanges(demoHeaders);
  const createChange = useCreateCompensationMutation(demoHeaders);

  return (
    <div className="space-y-6">
      <header className="rounded-[2rem] border border-white/70 bg-white/85 p-6 shadow-card">
        <p className="text-xs uppercase tracking-[0.35em] text-coral-600">Compensation</p>
        <h1 className="mt-2 text-4xl text-ink-900">Salary change workflow</h1>
      </header>
      <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <article className="rounded-[2rem] border border-white/70 bg-white p-6 shadow-card">
          <h2 className="text-xl text-ink-900">Change log</h2>
          <pre className="mt-4 overflow-auto rounded-2xl bg-ink-50 p-4 text-xs text-ink-700">
            {JSON.stringify(changes.data?.data ?? [], null, 2)}
          </pre>
        </article>
        <article className="rounded-[2rem] border border-white/70 bg-ink-900 p-6 text-white shadow-card">
          <h2 className="text-xl">Create demo change</h2>
          <button
            className="mt-4 rounded-2xl bg-coral-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-coral-600"
            onClick={() =>
              createChange.mutate({
                tenantId: "tenant_demo_001",
                workerId: "worker_demo_001",
                effectiveDate: new Date(Date.now() + 86_400_000).toISOString(),
                currencyCode: "USD",
                previousSalary: 100000,
                newSalary: 112500,
                reason: "Annual performance adjustment"
              })
            }
          >
            Create demo salary change
          </button>
        </article>
      </section>
    </div>
  );
}
