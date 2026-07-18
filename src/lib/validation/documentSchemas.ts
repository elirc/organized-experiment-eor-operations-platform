/*
What this file does: Validates document metadata before files are linked to workers or other entities.
What calls it: Document routes and document service tests.
What it calls: Shared validation helpers and Zod.
Junior gotcha: Trusting entityType/entityId from the client without tenant checks would let one tenant attach files to another tenant's worker.
*/

import { z } from "zod";
import { trimmedString } from "@/lib/validation/common";

export const createDocumentSchema = z.object({
  tenantId: z.string().trim().min(8),
  workerId: z.string().trim().min(8).optional(),
  entityType: z.enum(["WORKER", "CONTRACT", "ONBOARDING_CASE", "COMPLIANCE_TASK"]),
  entityId: z.string().trim().min(8),
  fileName: trimmedString(1),
  mimeType: trimmedString(3),
  storageKey: trimmedString(3)
});

export const documentActionSchema = z.object({
  documentId: z.string().trim().min(8),
  nextStatus: z.enum(["UPLOADED", "VERIFIED", "ARCHIVED"])
});

// ⚠️ SENIOR NOTE: Document ownership is tenant-scoped later; this file only validates structure.
