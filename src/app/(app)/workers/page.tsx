/*
What this file does: Shows the tenant worker list and a minimal create form surface.
What calls it: The app shell navigation.
What it calls: useWorkers() and useCreateWorkerMutation().
Junior gotcha: Pages like this should keep form payloads aligned with the schema boundary, not hand-build request bodies loosely.
*/

"use client";

import { useState } from "react";
import { demoHeaders } from "@/lib/demo-session";
import { useCreateWorkerMutation, useWorkers } from "@/hooks/useWorkers";

export default function WorkersPage() {
  const [search, setSearch] = useState("");
  const workers = useWorkers(demoHeaders, { search: search || undefined });
  const createWorker = useCreateWorkerMutation(demoHeaders);

  return (
    <div className="space-y-6">
      <header className="rounded-[2rem] border border-white/70 bg-white/85 p-6 shadow-card">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.35em] text-coral-600">Workers</p>
            <h1 className="mt-2 text-4xl text-ink-900">People operations directory</h1>
          </div>
          <input
            className="w-full rounded-2xl border border-ink-200 bg-white px-4 py-3 text-sm outline-none ring-0 focus:border-coral-500 md:max-w-sm"
            placeholder="Search workers"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </header>
      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="rounded-[2rem] border border-white/70 bg-white p-6 shadow-card">
          <h2 className="text-xl text-ink-900">Current workers</h2>
          <pre className="mt-4 overflow-auto rounded-2xl bg-ink-50 p-4 text-xs text-ink-700">
            {JSON.stringify(workers.data?.data ?? [], null, 2)}
          </pre>
        </section>
        <section className="rounded-[2rem] border border-white/70 bg-ink-900 p-6 text-white shadow-card">
          <h2 className="text-xl">Quick create</h2>
          <p className="mt-2 text-sm leading-6 text-ink-200">
            This simple form is enough to exercise the POST /api/workers flow in the codebase.
          </p>
          <button
            className="mt-4 rounded-2xl bg-coral-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-coral-600"
            onClick={() =>
              createWorker.mutate({
                tenantId: "tenant_demo_001",
                employeeNumber: `E-${Math.floor(Math.random() * 10000)}`,
                firstName: "Avery",
                lastName: "Nguyen",
                workEmail: `avery.${Date.now()}@example.com`,
                countryCode: "US",
                jobTitle: "People Operations Specialist",
                employmentType: "EOR"
              })
            }
          >
            Create demo worker
          </button>
        </section>
      </div>
    </div>
  );
}
