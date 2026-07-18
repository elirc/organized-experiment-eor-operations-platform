/*
What this file does: Exposes worker detail, update, and status transition endpoints.
What calls it: Worker detail pages and worker lifecycle tests.
What it calls: Auth context, validation, and workerService methods.
Junior gotcha: Mixing detail edits and state transitions without explicit branching makes it too easy to skip workflow checks.
*/

import { buildRequestContext } from "@/lib/auth/request-context";
import { routeErrorResponse } from "@/lib/http/route-error";
import { validationErrorResponse } from "@/lib/http/validation";
import { updateWorkerInputSchema, workerStatusUpdateSchema } from "@/lib/validation/workerSchemas";
import { createAppContainer } from "@/server/container";
import { ValidationAppError } from "@/lib/errors";

const container = createAppContainer();

export async function GET(_request: Request, { params }: { params: { workerId: string } }) {
  try {
    const context = buildRequestContext(_request.headers, { requireTenant: true });
    const worker = await container.workerService.getWorker(context, params.workerId);
    return Response.json({ data: worker });
  } catch (error) {
    return validationErrorResponse(error) ?? routeErrorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: { params: { workerId: string } }) {
  try {
    const context = buildRequestContext(request.headers, { requireTenant: true });
    const body = await request.json();
    // ⚠️ SENIOR NOTE: This branch intentionally separates state transitions from profile edits so permission checks stay obvious.
    if ("nextStatus" in body) {
      const input = workerStatusUpdateSchema.parse({ workerId: params.workerId, nextStatus: body.nextStatus });
      const worker = await container.workerService.changeWorkerStatus(context, input.workerId, input.nextStatus);
      return Response.json({ data: worker });
    }

    const input = updateWorkerInputSchema.parse({ ...body, workerId: params.workerId });
    const { workerId, ...changes } = input;
    if (Object.keys(changes).length === 0) {
      throw new ValidationAppError("At least one worker field is required");
    }
    const worker = await container.workerService.updateWorker(context, { workerId, ...changes });
    return Response.json({ data: worker });
  } catch (error) {
    return validationErrorResponse(error) ?? routeErrorResponse(error);
  }
}
