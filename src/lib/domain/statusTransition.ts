/*
What this file does: Provides a reusable status-transition guard for workflow state machines.
What calls it: Onboarding, contract, compensation, and compliance services.
What it calls: TransitionError when a request tries to jump to an invalid state.
Junior gotcha: Hand-writing transition checks per service usually leaves one illegal path unblocked.
*/

import { TransitionError } from "@/lib/errors";

export function assertTransitionAllowed<T extends string>(params: {
  entityName: string;
  current: T;
  next: T;
  allowedTransitions: Record<T, readonly T[]>;
}) {
  const allowed = params.allowedTransitions[params.current] ?? [];
  if (!allowed.includes(params.next)) {
    // ⚠️ SENIOR NOTE: This is the last line of defense against silent workflow corruption.
    throw new TransitionError(`${params.entityName} cannot move from ${params.current} to ${params.next}`);
  }
}
