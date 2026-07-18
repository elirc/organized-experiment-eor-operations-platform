/*
What this file does: Validates contract draft creation and lifecycle actions.
What calls it: Contract routes, contract tests, and service entry points.
What it calls: Shared validation helpers and Zod.
Junior gotcha: Letting a salary change through without effectiveDate and currency guarantees later payroll confusion.
*/

import { z } from "zod";
import { contractStatuses } from "@/lib/domain/statuses";
import { countryCodeSchema, currencyCodeSchema, isoDateSchema, positiveMoneySchema, trimmedString } from "@/lib/validation/common";

export const createContractSchema = z.object({
  tenantId: z.string().trim().min(8),
  workerId: z.string().trim().min(8),
  countryCode: countryCodeSchema,
  templateKey: trimmedString(2),
  currencyCode: currencyCodeSchema,
  annualSalary: positiveMoneySchema,
  effectiveDate: isoDateSchema,
  clauseSummary: z.array(trimmedString(2)).default([])
});

export const contractLifecycleSchema = z.object({
  contractId: z.string().trim().min(8),
  nextStatus: z.enum(contractStatuses)
});

// ⚠️ SENIOR NOTE: The onboarding prerequisite for activation is a service concern because it requires repository reads.
