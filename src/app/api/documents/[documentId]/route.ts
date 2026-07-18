/*
What this file does: Changes document verification or archival state.
What calls it: Document review UI and document state-transition tests.
What it calls: Auth context, validation, and documentService.changeDocumentStatus().
Junior gotcha: Archived documents should only be reachable through a tenant-aware path, never by a raw id alone.
*/

import { buildRequestContext } from "@/lib/auth/request-context";
import { routeErrorResponse } from "@/lib/http/route-error";
import { validationErrorResponse } from "@/lib/http/validation";
import { documentActionSchema } from "@/lib/validation/documentSchemas";
import { createAppContainer } from "@/server/container";

const container = createAppContainer();

export async function PATCH(request: Request, { params }: { params: { documentId: string } }) {
  try {
    const context = buildRequestContext(request.headers, { requireTenant: true });
    const body = await request.json();
    const input = documentActionSchema.parse({
      documentId: params.documentId,
      nextStatus: body.nextStatus
    });
    const document = await container.documentService.changeDocumentStatus(context, input);
    return Response.json({ data: document });
  } catch (error) {
    return validationErrorResponse(error) ?? routeErrorResponse(error);
  }
}
