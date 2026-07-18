/*
What this file does: Shows compliance tasks and country rules in one operational view.
What calls it: The app shell navigation.
What it calls: useComplianceTasks(), useCountryRules(), and their create mutations.
Junior gotcha: Compliance screens often hide the difference between tasks and rules, but the code should keep them separate.
*/

"use client";

import { demoHeaders } from "@/lib/demo-session";
import { useComplianceTasks } from "@/hooks/useComplianceTasks";
import { useCountryRules } from "@/hooks/useCountryRules";

export default function CompliancePage() {
  const tasks = useComplianceTasks(demoHeaders, {});
  const rules = useCountryRules(demoHeaders);

  return (
    <div className="space-y-6">
      <header className="rounded-[2rem] border border-white/70 bg-white/85 p-6 shadow-card">
        <p className="text-xs uppercase tracking-[0.35em] text-coral-600">Compliance</p>
        <h1 className="mt-2 text-4xl text-ink-900">Tasks and country rules</h1>
      </header>
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-[2rem] border border-white/70 bg-white p-6 shadow-card">
          <h2 className="text-xl text-ink-900">Open tasks</h2>
          <pre className="mt-4 overflow-auto rounded-2xl bg-ink-50 p-4 text-xs text-ink-700">
            {JSON.stringify(tasks.data?.data ?? [], null, 2)}
          </pre>
        </section>
        <section className="rounded-[2rem] border border-white/70 bg-white p-6 shadow-card">
          <h2 className="text-xl text-ink-900">Active rules</h2>
          <pre className="mt-4 overflow-auto rounded-2xl bg-ink-50 p-4 text-xs text-ink-700">
            {JSON.stringify(rules.data?.data ?? [], null, 2)}
          </pre>
        </section>
      </div>
    </div>
  );
}
