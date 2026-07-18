/*
What this file does: Creates contract drafts for tenant workers.
What calls it: Contract creation UI and contract tests.
What it calls: Auth context, validation, and contractService.createContract().
Junior gotcha: A contract draft without tenant scoping can become a legal liability if it points at the wrong worker.
*/

import { buildRequestContext } from "@/lib/auth/request-context";
import { routeErrorResponse } from "@/lib/http/route-error";
import { validationErrorResponse } from "@/lib/http/validation";
import { createContractSchema } from "@/lib/validation/contractSchemas";
import { createAppContainer } from "@/server/container";

const container = createAppContainer();

export async function GET(request: Request) {
  try {
    const context = buildRequestContext(request.headers, { requireTenant: true });
    const url = new URL(request.url);
    // ⚠️ SENIOR NOTE: Contract list reads still stay inside the tenant boundary even when filtered by worker.
    const workerId = url.searchParams.get("workerId") ?? undefined;
    const contracts = await container.contractService.listContracts(context, workerId);
    return Response.json({ data: contracts });
  } catch (error) {
    return validationErrorResponse(error) ?? routeErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const context = buildRequestContext(request.headers, { requireTenant: true });
    const body = await request.json();
    const input = createContractSchema.parse(body);
    const contract = await container.contractService.createContract(context, input);
    return Response.json({ data: contract }, { status: 201 });
  } catch (error) {
    return validationErrorResponse(error) ?? routeErrorResponse(error);
  }
}
