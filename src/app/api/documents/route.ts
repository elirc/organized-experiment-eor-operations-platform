/*
What this file does: Creates document records for worker-related files.
What calls it: Document upload UI and document tests.
What it calls: Auth context, validation, and documentService.createDocument().
Junior gotcha: Document metadata may look harmless, but it still participates in tenant isolation.
*/

import { buildRequestContext } from "@/lib/auth/request-context";
import { routeErrorResponse } from "@/lib/http/route-error";
import { validationErrorResponse } from "@/lib/http/validation";
import { createDocumentSchema } from "@/lib/validation/documentSchemas";
import { createAppContainer } from "@/server/container";

const container = createAppContainer();

export async function POST(request: Request) {
  try {
    const context = buildRequestContext(request.headers, { requireTenant: true });
    const body = await request.json();
    // ⚠️ SENIOR NOTE: Document metadata is validated at the route so the repository only ever sees trusted shape data.
    const input = createDocumentSchema.parse(body);
    const document = await container.documentService.createDocument(context, input);
    return Response.json({ data: document }, { status: 201 });
  } catch (error) {
    return validationErrorResponse(error) ?? routeErrorResponse(error);
  }
}
