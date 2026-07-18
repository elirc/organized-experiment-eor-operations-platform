/*
What this file does: Centralizes the workflow status vocabularies used by validation, services, and docs.
What calls it: Zod schemas, services, and tests.
What it calls: Nothing.
Junior gotcha: Copying string literals into multiple files makes state transitions drift over time.
*/

export const workerStatuses = ["DRAFT", "ACTIVE", "ON_LEAVE", "TERMINATED"] as const;
export type WorkerStatus = (typeof workerStatuses)[number];

export const onboardingStatuses = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "READY_FOR_REVIEW",
  "APPROVED",
  "REJECTED",
  "COMPLETED"
] as const;
export type OnboardingStatus = (typeof onboardingStatuses)[number];

export const contractStatuses = [
  "DRAFT",
  "PENDING_SIGNATURE",
  "ACTIVE",
  "ENDED",
  "CANCELLED"
] as const;
export type ContractStatus = (typeof contractStatuses)[number];

export const compensationChangeStatuses = [
  "PROPOSED",
  "APPROVED",
  "SCHEDULED",
  "APPLIED",
  "REJECTED"
] as const;
export type CompensationChangeStatus = (typeof compensationChangeStatuses)[number];

export const complianceTaskStatuses = ["OPEN", "BLOCKED", "DONE", "WAIVED"] as const;
export type ComplianceTaskStatus = (typeof complianceTaskStatuses)[number];

export const documentStatuses = ["UPLOADED", "VERIFIED", "ARCHIVED"] as const;
export type DocumentStatus = (typeof documentStatuses)[number];

export const platformRoles = ["PLATFORM_ADMIN", "SUPPORT", "NONE"] as const;
export type PlatformRole = (typeof platformRoles)[number];

export const tenantRoles = [
  "TENANT_ADMIN",
  "HR_ADMIN",
  "PAYROLL_MANAGER",
  "COMPLIANCE_MANAGER",
  "VIEWER"
] as const;
export type TenantRole = (typeof tenantRoles)[number];
