/*
What this file does: Turns Zod failures into the API error payload used by route handlers.
What calls it: app/api/* route handlers.
What it calls: ZodError only.
Junior gotcha: Letting raw Zod internals leak directly into responses makes the API shape harder to stabilize later.
*/

import { ZodError } from "zod";

export function validationErrorResponse(error: unknown) {
  if (error instanceof ZodError) {
    return Response.json(
      {
        error: {
          code: "VALIDATION_FAILED",
          message: "Request validation failed",
          issues: error.issues
        }
      },
      { status: 400 }
    );
  }

  return null;
}
