/*
Why this test exists: It proves the validation boundary rejects malformed worker payloads before services see them.
What it catches: Bad input shapes, especially invalid country/email formats that can otherwise seep into the database.
*/

import { describe, expect, it } from "vitest";
import { createWorkerInputSchema } from "./workerSchemas";

describe("createWorkerInputSchema", () => {
  it("rejects a malformed worker payload", () => {
    const result = createWorkerInputSchema.safeParse({
      tenantId: "tenant_demo_001",
      employeeNumber: "E-1",
      firstName: "Ada",
      lastName: "Lovelace",
      workEmail: "not-an-email",
      countryCode: "USA",
      jobTitle: "Engineer",
      employmentType: "FULL_TIME"
    });

    expect(result.success).toBe(false);
  });
});
