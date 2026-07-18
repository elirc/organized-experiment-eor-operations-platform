/*
What this file does: Validates worker profile inputs and query filters before they reach the service layer.
What calls it: Worker routes, worker tests, and the worker service entry points.
What it calls: Shared validation helpers and Zod.
Junior gotcha: Allowing arbitrary employeeNumber formats or empty names here makes downstream uniqueness bugs harder to understand.
*/

import { z } from "zod";
import { countryCodeSchema, emailSchema, isoDateSchema, trimmedString } from "@/lib/validation/common";
import { workerStatuses } from "@/lib/domain/statuses";

export const workerListQuerySchema = z.object({
  status: z.enum(workerStatuses).optional(),
  countryCode: countryCodeSchema.optional(),
  search: z.string().trim().min(1).optional()
});

export const createWorkerInputSchema = z.object({
  tenantId: z.string().trim().min(8),
  employeeNumber: trimmedString(3),
  firstName: trimmedString(1),
  lastName: trimmedString(1),
  preferredName: z.string().trim().min(1).optional(),
  workEmail: emailSchema,
  countryCode: countryCodeSchema,
  region: z.string().trim().min(1).optional(),
  city: z.string().trim().min(1).optional(),
  jobTitle: trimmedString(2),
  department: z.string().trim().min(1).optional(),
  employmentType: z.enum(["FULL_TIME", "PART_TIME", "CONTRACTOR", "EOR"]),
  startDate: isoDateSchema.optional()
});

// ⚠️ SENIOR NOTE: Employee number uniqueness is enforced in the service/repository layer, not here, because it depends on tenant data.

export const updateWorkerInputSchema = createWorkerInputSchema.partial().extend({
  workerId: z.string().trim().min(8)
});

export const workerStatusUpdateSchema = z.object({
  workerId: z.string().trim().min(8),
  nextStatus: z.enum(workerStatuses)
});
