/*
What this file does: Validates compliance task creation, resolution, and rule input.
What calls it: Compliance routes, background job code, and tests.
What it calls: Shared validation helpers and Zod.
Junior gotcha: Marking a blocked compliance task as resolved without a reason creates audit noise and hides real blockers.
*/

import { z } from "zod";
import { complianceTaskStatuses } from "@/lib/domain/statuses";
import { countryCodeSchema, isoDateSchema, trimmedString } from "@/lib/validation/common";

export const complianceTaskListQuerySchema = z.object({
  status: z.enum(complianceTaskStatuses).optional(),
  workerId: z.string().trim().min(8).optional()
});

export const createComplianceTaskSchema = z.object({
  tenantId: z.string().trim().min(8),
  workerId: z.string().trim().min(8).optional(),
  title: trimmedString(3),
  description: trimmedString(5),
  dueDate: isoDateSchema,
  blockedReason: z.string().trim().min(1).optional()
});

export const complianceTaskActionSchema = z.object({
  complianceTaskId: z.string().trim().min(8),
  nextStatus: z.enum(complianceTaskStatuses),
  reason: z.string().trim().min(1).optional()
});

export const countryRuleSchema = z
  .object({
    tenantId: z.string().trim().min(8),
    countryCode: countryCodeSchema,
    ruleKey: trimmedString(2),
    ruleValue: z.record(z.unknown()),
    effectiveFrom: isoDateSchema,
    effectiveTo: isoDateSchema.optional(),
    isActive: z.boolean().default(true)
  })
  .refine((input) => !input.effectiveTo || input.effectiveTo >= input.effectiveFrom, {
    message: "effectiveTo must be on or after effectiveFrom",
    path: ["effectiveTo"]
  });

// ⚠️ SENIOR NOTE: Blocking or waiving tasks still requires service-side permission and audit checks after validation.
