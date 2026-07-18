/*
What this file does: Creates onboarding cases for tenant workers.
What calls it: Onboarding UI and onboarding tests.
What it calls: Auth context, validation, and onboardingService.
Junior gotcha: A case created for the wrong tenant is a classic multi-tenant leak and should be rejected immediately.
*/

import { buildRequestContext } from "@/lib/auth/request-context";
import { routeErrorResponse } from "@/lib/http/route-error";
import { validationErrorResponse } from "@/lib/http/validation";
import { createOnboardingCaseSchema } from "@/lib/validation/onboardingSchemas";
import { createAppContainer } from "@/server/container";

const container = createAppContainer();

export async function POST(request: Request) {
  try {
    const context = buildRequestContext(request.headers, { requireTenant: true });
    const body = await request.json();
    const input = createOnboardingCaseSchema.parse(body);
    const caseRecord = await container.onboardingService.createOnboardingCase(context, input);
    return Response.json({ data: caseRecord }, { status: 201 });
  } catch (error) {
    return validationErrorResponse(error) ?? routeErrorResponse(error);
  }
}
