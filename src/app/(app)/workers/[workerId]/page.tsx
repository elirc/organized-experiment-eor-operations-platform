/*
What this file does: Shows one worker record with related contracts and update actions.
What calls it: Browser navigation from the workers list or a direct link.
What it calls: useWorker(), useContracts(), and the worker mutation hooks.
Junior gotcha: Detail pages are where you notice whether query keys and invalidation are wired correctly.
*/

"use client";

import { useState } from "react";
import { demoHeaders } from "@/lib/demo-session";
import { useContracts } from "@/hooks/useContracts";
import { useUpdateWorkerMutation, useWorker } from "@/hooks/useWorker";

export default function WorkerDetailPage({ params }: { params: { workerId: string } }) {
  const [nextStatus, setNextStatus] = useState("ACTIVE");
  const worker = useWorker(demoHeaders, params.workerId);
  const contracts = useContracts(demoHeaders, params.workerId);
  const updateWorker = useUpdateWorkerMutation(demoHeaders, params.workerId);

  return (
    <div className="space-y-6">
      <header className="rounded-[2rem] border border-white/70 bg-white/85 p-6 shadow-card">
        <p className="text-xs uppercase tracking-[0.35em] text-coral-600">Worker detail</p>
        <h1 className="mt-2 text-4xl text-ink-900">{params.workerId}</h1>
      </header>
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-[2rem] border border-white/70 bg-white p-6 shadow-card">
          <h2 className="text-xl text-ink-900">Profile</h2>
          <pre className="mt-4 overflow-auto rounded-2xl bg-ink-50 p-4 text-xs text-ink-700">
            {JSON.stringify(worker.data?.data ?? null, null, 2)}
          </pre>
        </section>
        <section className="rounded-[2rem] border border-white/70 bg-white p-6 shadow-card">
          <h2 className="text-xl text-ink-900">Change status</h2>
          <select
            className="mt-4 w-full rounded-2xl border border-ink-200 bg-white px-4 py-3 text-sm"
            value={nextStatus}
            onChange={(event) => setNextStatus(event.target.value)}
          >
            <option value="ACTIVE">ACTIVE</option>
            <option value="ON_LEAVE">ON_LEAVE</option>
            <option value="TERMINATED">TERMINATED</option>
          </select>
          <button
            className="mt-4 rounded-2xl bg-ink-900 px-4 py-3 text-sm font-semibold text-white"
            onClick={() => updateWorker.mutate({ nextStatus })}
          >
            Apply status
          </button>
          <h3 className="mt-8 text-lg text-ink-900">Contracts</h3>
          <pre className="mt-4 overflow-auto rounded-2xl bg-ink-50 p-4 text-xs text-ink-700">
            {JSON.stringify(contracts.data?.data ?? [], null, 2)}
          </pre>
        </section>
      </div>
    </div>
  );
}
