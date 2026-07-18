/*
What this file does: Provides the main shell used by the app-area pages.
What calls it: src/app/(app)/layout.tsx.
What it calls: Next.js Link and the child page tree.
Junior gotcha: Repeating navigation in every page would make the codebase harder to scan and maintain.
*/

import Link from "next/link";
import type { ReactNode } from "react";

const navItems = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/workers", label: "Workers" },
  { href: "/contracts", label: "Contracts" },
  { href: "/compensation", label: "Compensation" },
  { href: "/compliance", label: "Compliance" }
];

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(231,111,81,0.16),_transparent_28%),linear-gradient(180deg,#0f1728_0%,#131d32_52%,#eef2f7_100%)] text-ink-900">
      <div className="mx-auto flex min-h-screen w-full max-w-7xl gap-6 px-4 py-6 lg:px-8">
        <aside className="hidden w-64 shrink-0 rounded-3xl border border-white/60 bg-white/75 p-6 shadow-card backdrop-blur lg:block">
          <div className="mb-8">
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-coral-600">EOR Platform</p>
            <h1 className="mt-3 font-serif text-3xl leading-none text-ink-900">Global workforce operations</h1>
            <p className="mt-3 text-sm leading-6 text-ink-600">
              A learning build for contracts, onboarding, compensation, compliance, and tenant-safe workflows.
            </p>
          </div>
          <nav className="space-y-2">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="block rounded-2xl border border-transparent px-4 py-3 text-sm font-medium text-ink-700 transition hover:border-ink-200 hover:bg-ink-50"
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="mt-8 rounded-2xl bg-ink-900 p-4 text-ink-50">
            <p className="text-xs uppercase tracking-[0.3em] text-ink-200">Learning mode</p>
            <p className="mt-2 text-sm leading-6 text-ink-100">
              All browser requests use the demo session from <code>src/lib/demo-session.ts</code>.
            </p>
          </div>
        </aside>
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
