/*
What this file does: Shows contracts for the tenant and exposes a demo create action.
What calls it: Browser navigation from the app shell.
What it calls: useContracts() and useCreateContractMutation().
Junior gotcha: Contract creation often needs a happy-path demo button so reviewers can exercise the route quickly.
*/

"use client";

import { useContractStatusMutation, useCreateContractMutation, useContracts } from "@/hooks/useContracts";
import { demoHeaders } from "@/lib/demo-session";

export default function ContractsPage() {
  const contracts = useContracts(demoHeaders);
  const createContract = useCreateContractMutation(demoHeaders);
  const firstContract = contracts.data?.data?.[0] as { id?: string; status?: string } | undefined;
  const contractStatusMutation = useContractStatusMutation(demoHeaders, firstContract?.id ?? "");

  return (
    <div className="space-y-6">
      <header className="rounded-[2rem] border border-white/70 bg-white/85 p-6 shadow-card">
        <p className="text-xs uppercase tracking-[0.35em] text-coral-600">Contracts</p>
        <h1 className="mt-2 text-4xl text-ink-900">Legal employment records</h1>
      </header>
      <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <article className="rounded-[2rem] border border-white/70 bg-white p-6 shadow-card">
          <h2 className="text-xl text-ink-900">Contract list</h2>
          <pre className="mt-4 overflow-auto rounded-2xl bg-ink-50 p-4 text-xs text-ink-700">
            {JSON.stringify(contracts.data?.data ?? [], null, 2)}
          </pre>
        </article>
        <article className="rounded-[2rem] border border-white/70 bg-ink-900 p-6 text-white shadow-card">
          <h2 className="text-xl">Create demo contract</h2>
          <button
            className="mt-4 rounded-2xl bg-coral-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-coral-600"
            onClick={() =>
              createContract.mutate({
                tenantId: "tenant_demo_001",
                workerId: "worker_demo_001",
                countryCode: "US",
                templateKey: "US-EOR-DEFAULT",
                currencyCode: "USD",
                annualSalary: 120000,
                effectiveDate: new Date().toISOString(),
                clauseSummary: ["Standard confidentiality clause", "Country-specific statutory benefits"]
              })
            }
          >
            Create demo contract
          </button>
          <button
            className="mt-3 rounded-2xl border border-white/20 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!firstContract?.id}
            onClick={() => contractStatusMutation.mutate(firstContract?.status === "DRAFT" ? "PENDING_SIGNATURE" : "ACTIVE")}
          >
            Advance first contract
          </button>
        </article>
      </section>
    </div>
  );
}
