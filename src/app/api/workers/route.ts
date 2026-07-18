/*
What this file does: Exposes tenant-scoped worker list and create endpoints.
What calls it: The workers page and worker-related tests.
What it calls: Auth context, validation schemas, and workerService methods from the server container.
Junior gotcha: Fetching before authorization or validation would expose data shape and waste work on forbidden requests.
*/

import { buildRequestContext } from "@/lib/auth/request-context";
import { routeErrorResponse } from "@/lib/http/route-error";
import { validationErrorResponse } from "@/lib/http/validation";
import { createWorkerInputSchema, workerListQuerySchema } from "@/lib/validation/workerSchemas";
import { createAppContainer } from "@/server/container";

const container = createAppContainer();

export async function GET(request: Request) {
  try {
    const context = buildRequestContext(request.headers, { requireTenant: true });
    const url = new URL(request.url);
    const query = workerListQuerySchema.parse({
      status: url.searchParams.get("status") ?? undefined,
      countryCode: url.searchParams.get("countryCode") ?? undefined,
      search: url.searchParams.get("search") ?? undefined
    });
    const workers = await container.workerService.listWorkers(context, query);
    return Response.json({ data: workers });
  } catch (error) {
    return validationErrorResponse(error) ?? routeErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const context = buildRequestContext(request.headers, { requireTenant: true });
    const body = await request.json();
    // ⚠️ SENIOR NOTE: The route validates before delegation so the service never has to interpret malformed client payloads.
    const input = createWorkerInputSchema.parse(body);
    const worker = await container.workerService.createWorker(context, input);
    return Response.json({ data: worker }, { status: 201 });
  } catch (error) {
    return validationErrorResponse(error) ?? routeErrorResponse(error);
  }
}
