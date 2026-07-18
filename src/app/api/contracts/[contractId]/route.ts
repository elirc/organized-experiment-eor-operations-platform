/*
What this file does: Advances contract lifecycle status changes.
What calls it: Contract review and activation UI flows.
What it calls: Auth context, validation, and contractService.changeContractStatus().
Junior gotcha: This endpoint is where activation needs to stop if onboarding or signatures are missing.
*/

import { buildRequestContext } from "@/lib/auth/request-context";
import { routeErrorResponse } from "@/lib/http/route-error";
import { validationErrorResponse } from "@/lib/http/validation";
import { contractLifecycleSchema } from "@/lib/validation/contractSchemas";
import { createAppContainer } from "@/server/container";

const container = createAppContainer();

export async function PATCH(request: Request, { params }: { params: { contractId: string } }) {
  try {
    const context = buildRequestContext(request.headers, { requireTenant: true });
    const body = await request.json();
    // ⚠️ SENIOR NOTE: This handler only forwards validated state changes; all prerequisite checks stay in the service layer.
    const input = contractLifecycleSchema.parse({
      contractId: params.contractId,
      nextStatus: body.nextStatus
    });
    const contract = await container.contractService.changeContractStatus(context, input);
    return Response.json({ data: contract });
  } catch (error) {
    return validationErrorResponse(error) ?? routeErrorResponse(error);
  }
}
