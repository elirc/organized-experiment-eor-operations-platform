/*
What this file does: Lists and creates tenant-specific country rules.
What calls it: Compliance admin UI and country-rule tests.
What it calls: Auth context, validation, and complianceService country-rule methods.
Junior gotcha: Rules are reference data, but they still need tenant scoping because they affect business outcomes.
*/

import { buildRequestContext } from "@/lib/auth/request-context";
import { routeErrorResponse } from "@/lib/http/route-error";
import { validationErrorResponse } from "@/lib/http/validation";
import { countryRuleSchema } from "@/lib/validation/complianceSchemas";
import { createAppContainer } from "@/server/container";

const container = createAppContainer();

export async function GET(request: Request) {
  try {
    const context = buildRequestContext(request.headers, { requireTenant: true });
    const url = new URL(request.url);
    const rules = await container.complianceService.listCountryRules(context, {
      countryCode: url.searchParams.get("countryCode") ?? undefined
    });
    return Response.json({ data: rules });
  } catch (error) {
    return validationErrorResponse(error) ?? routeErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const context = buildRequestContext(request.headers, { requireTenant: true });
    const body = await request.json();
    // ⚠️ SENIOR NOTE: Country-rule writes are routed through the service so audit logging stays centralized.
    const input = countryRuleSchema.parse(body);
    const rule = await container.complianceService.createCountryRule(context, input);
    return Response.json({ data: rule }, { status: 201 });
  } catch (error) {
    return validationErrorResponse(error) ?? routeErrorResponse(error);
  }
}
