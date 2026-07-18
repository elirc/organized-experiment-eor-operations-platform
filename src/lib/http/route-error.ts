/*
What this file does: Converts domain errors into a stable JSON response shape for Next.js route handlers.
What calls it: app/api/*/route.ts handlers.
What it calls: AppError subclasses from src/lib/errors.ts.
Junior gotcha: Swallowing the original status code makes rejected requests look like server bugs.
*/

import { AppError } from "@/lib/errors";

export function routeErrorResponse(error: unknown) {
  if (error instanceof AppError) {
    return Response.json(
      {
        error: {
          code: error.code,
          message: error.message
        }
      },
      { status: error.statusCode }
    );
  }

  return Response.json(
    {
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "Something went wrong"
      }
    },
    { status: 500 }
  );
}
