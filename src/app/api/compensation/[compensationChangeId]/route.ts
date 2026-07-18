/*
What this file does: Moves compensation changes through approval and application states.
What calls it: Compensation review UI and payroll state-transition tests.
What it calls: Auth context, validation, and compensationService.changeCompensationStatus().
Junior gotcha: Applying a compensation change too early is a subtle but serious payroll defect.
*/

import { buildRequestContext } from "@/lib/auth/request-context";
import { routeErrorResponse } from "@/lib/http/route-error";
import { validationErrorResponse } from "@/lib/http/validation";
import { compensationChangeActionSchema } from "@/lib/validation/compensationSchemas";
import { createAppContainer } from "@/server/container";

const container = createAppContainer();

export async function PATCH(request: Request, { params }: { params: { compensationChangeId: string } }) {
  try {
    const context = buildRequestContext(request.headers, { requireTenant: true });
    const body = await request.json();
    const input = compensationChangeActionSchema.parse({
      compensationChangeId: params.compensationChangeId,
      nextStatus: body.nextStatus
    });
    const change = await container.compensationService.changeCompensationStatus(context, input);
    return Response.json({ data: change });
  } catch (error) {
    return validationErrorResponse(error) ?? routeErrorResponse(error);
  }
}
