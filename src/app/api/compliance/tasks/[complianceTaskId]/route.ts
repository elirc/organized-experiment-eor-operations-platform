/*
What this file does: Moves compliance tasks through blocked, resolved, or waived states.
What calls it: Compliance task review UI and transition tests.
What it calls: Auth context, validation, and complianceService.changeComplianceTaskStatus().
Junior gotcha: A blocked task without a reason is a regulatory smell and should be rejected right here.
*/

import { buildRequestContext } from "@/lib/auth/request-context";
import { routeErrorResponse } from "@/lib/http/route-error";
import { validationErrorResponse } from "@/lib/http/validation";
import { complianceTaskActionSchema } from "@/lib/validation/complianceSchemas";
import { createAppContainer } from "@/server/container";

const container = createAppContainer();

export async function PATCH(request: Request, { params }: { params: { complianceTaskId: string } }) {
  try {
    const context = buildRequestContext(request.headers, { requireTenant: true });
    const body = await request.json();
    const input = complianceTaskActionSchema.parse({
      complianceTaskId: params.complianceTaskId,
      nextStatus: body.nextStatus,
      reason: body.reason
    });
    const task = await container.complianceService.changeComplianceTaskStatus(context, input);
    return Response.json({ data: task });
  } catch (error) {
    return validationErrorResponse(error) ?? routeErrorResponse(error);
  }
}
