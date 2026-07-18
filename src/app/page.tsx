/*
What this file does: Gives the landing page a clear entry point into the learning app.
What calls it: Root navigation and external users.
What it calls: Next.js Link only.
Junior gotcha: A landing page that looks like an app page often confuses the first-time reader about the codebase structure.
*/

import Link from "next/link";

const highlights = [
  "Tenant-safe worker profiles",
  "Onboarding and contract state machines",
  "Compensation approvals with effective-date checks",
  "Compliance tasks, rules, documents, and audit trails"
];

export default function LandingPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-6xl items-center px-6 py-16">
      <section className="grid gap-10 lg:grid-cols-[1.2fr_0.8fr]">
        <div>
          <p className="mb-4 inline-flex rounded-full border border-ink-200 bg-white/80 px-4 py-2 text-xs font-semibold uppercase tracking-[0.35em] text-coral-600 shadow-card">
            Employer of Record learning platform
          </p>
          <h1 className="max-w-3xl text-5xl leading-[1.05] text-ink-900 md:text-6xl">
            Complex global workforce operations, built like a real enterprise system.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-ink-700">
            This project shows how a strong backend-oriented SaaS app can organize worker data, approvals,
            compliance, and tenant boundaries without hiding the important decisions.
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link
              href="/dashboard"
              className="rounded-2xl bg-ink-900 px-5 py-3 text-sm font-semibold text-white shadow-card transition hover:bg-ink-800"
            >
              Open dashboard
            </Link>
            <Link
              href="/workers"
              className="rounded-2xl border border-ink-200 bg-white/85 px-5 py-3 text-sm font-semibold text-ink-800 shadow-card transition hover:bg-white"
            >
              Browse workers
            </Link>
          </div>
        </div>
        <div className="rounded-[2rem] border border-white/70 bg-white/80 p-6 shadow-card backdrop-blur">
          <h2 className="text-sm font-semibold uppercase tracking-[0.32em] text-ink-500">What is included</h2>
          <ul className="mt-5 space-y-3">
            {highlights.map((item) => (
              <li key={item} className="rounded-2xl bg-ink-50 px-4 py-3 text-sm font-medium text-ink-800">
                {item}
              </li>
            ))}
          </ul>
          <div className="mt-6 rounded-2xl bg-coral-500 px-5 py-4 text-white">
            <p className="text-sm font-semibold uppercase tracking-[0.3em] text-white/80">Learning focus</p>
            <p className="mt-2 text-sm leading-6 text-white/95">
              Follow the docs under <code>docs/architecture</code> and <code>docs/learning</code> to trace requests through the code.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
