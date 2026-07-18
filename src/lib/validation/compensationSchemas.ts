/*
What this file does: Validates compensation change requests and approval payloads.
What calls it: Compensation routes and compensation service tests.
What it calls: Shared validation helpers and Zod.
Junior gotcha: Allowing a negative or same-as-before amount here creates noisy approvals with no actual effect.
*/

import { z } from "zod";
import { compensationChangeStatuses } from "@/lib/domain/statuses";
import { currencyCodeSchema, isoDateSchema, positiveMoneySchema, trimmedString } from "@/lib/validation/common";

export const createCompensationChangeSchema = z
  .object({
    tenantId: z.string().trim().min(8),
    workerId: z.string().trim().min(8),
    effectiveDate: isoDateSchema,
    currencyCode: currencyCodeSchema,
    previousSalary: positiveMoneySchema,
    newSalary: positiveMoneySchema,
    reason: trimmedString(10)
  })
  .refine((input) => input.previousSalary !== input.newSalary, {
    message: "New salary must differ from previous salary",
    path: ["newSalary"]
  });

export const compensationChangeActionSchema = z.object({
  compensationChangeId: z.string().trim().min(8),
  nextStatus: z.enum(compensationChangeStatuses)
});

// ⚠️ SENIOR NOTE: Effective-date enforcement belongs in the service because the current time is part of the decision.
