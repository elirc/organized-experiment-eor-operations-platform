/*
What this file does: Creates compensation change proposals.
What calls it: Compensation workflow UI and payroll tests.
What it calls: Auth context, validation, and compensationService.createCompensationChange().
Junior gotcha: Salary changes are approval-heavy, so tenant checks here are non-negotiable.
*/

import { buildRequestContext } from "@/lib/auth/request-context";
import { routeErrorResponse } from "@/lib/http/route-error";
import { validationErrorResponse } from "@/lib/http/validation";
import { createCompensationChangeSchema } from "@/lib/validation/compensationSchemas";
import { createAppContainer } from "@/server/container";

const container = createAppContainer();

export async function GET(request: Request) {
  try {
    const context = buildRequestContext(request.headers, { requireTenant: true });
    const url = new URL(request.url);
    const workerId = url.searchParams.get("workerId") ?? undefined;
    const changes = await container.compensationService.listCompensationChanges(context, workerId);
    return Response.json({ data: changes });
  } catch (error) {
    return validationErrorResponse(error) ?? routeErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const context = buildRequestContext(request.headers, { requireTenant: true });
    const body = await request.json();
    // ⚠️ SENIOR NOTE: Compensation creation is validated here so the service can focus on approval and timing rules.
    const input = createCompensationChangeSchema.parse(body);
    const change = await container.compensationService.createCompensationChange(context, input);
    return Response.json({ data: change }, { status: 201 });
  } catch (error) {
    return validationErrorResponse(error) ?? routeErrorResponse(error);
  }
}
