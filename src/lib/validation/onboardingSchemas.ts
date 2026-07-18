/*
What this file does: Validates onboarding case creation and review actions.
What calls it: Onboarding routes and onboarding service tests.
What it calls: Shared validation helpers and Zod enums.
Junior gotcha: Accepting a status action without checking the case id or reason will make audit trails useless.
*/

import { z } from "zod";
import { onboardingStatuses } from "@/lib/domain/statuses";
import { trimmedString } from "@/lib/validation/common";

export const createOnboardingCaseSchema = z.object({
  tenantId: z.string().trim().min(8),
  workerId: z.string().trim().min(8),
  checklist: z.array(
    z.object({
      key: trimmedString(2),
      label: trimmedString(2),
      required: z.boolean().default(true)
    })
  ),
  assignedTo: z.string().trim().min(8).optional(),
  notes: z.string().trim().min(1).optional()
});

export const onboardingReviewSchema = z.object({
  onboardingCaseId: z.string().trim().min(8),
  nextStatus: z.enum(onboardingStatuses),
  notes: z.string().trim().min(1).optional()
});

// ⚠️ SENIOR NOTE: The review schema only checks shape; business gates like approval order still live in the service layer.
