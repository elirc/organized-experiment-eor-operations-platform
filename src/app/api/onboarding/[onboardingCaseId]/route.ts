/*
What this file does: Updates onboarding case status through the approved workflow.
What calls it: Onboarding review UI and onboarding transition tests.
What it calls: Auth context, validation, and onboardingService.reviewOnboardingCase().
Junior gotcha: This is where invalid state changes must be stopped before any worker activation side effects happen.
*/

import { buildRequestContext } from "@/lib/auth/request-context";
import { routeErrorResponse } from "@/lib/http/route-error";
import { validationErrorResponse } from "@/lib/http/validation";
import { onboardingReviewSchema } from "@/lib/validation/onboardingSchemas";
import { createAppContainer } from "@/server/container";

const container = createAppContainer();

export async function PATCH(request: Request, { params }: { params: { onboardingCaseId: string } }) {
  try {
    const context = buildRequestContext(request.headers, { requireTenant: true });
    const body = await request.json();
    const input = onboardingReviewSchema.parse({
      onboardingCaseId: params.onboardingCaseId,
      nextStatus: body.nextStatus,
      notes: body.notes
    });
    const updated = await container.onboardingService.reviewOnboardingCase(context, input);
    return Response.json({ data: updated });
  } catch (error) {
    return validationErrorResponse(error) ?? routeErrorResponse(error);
  }
}
