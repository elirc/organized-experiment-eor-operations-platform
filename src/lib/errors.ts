/*
What this file does: Provides typed errors that route handlers can translate into HTTP responses.
What calls it: Services, guards, route handlers, and tests.
What it calls: Nothing.
Junior gotcha: Returning raw Error messages from every layer makes authorization and validation failures hard to distinguish.
*/

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(message: string, statusCode: number, code: string) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super(message, 401, "UNAUTHORIZED");
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You are not allowed to perform this action") {
    super(message, 403, "FORBIDDEN");
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super(message, 404, "NOT_FOUND");
  }
}

export class ConflictError extends AppError {
  constructor(message = "Resource conflict") {
    super(message, 409, "CONFLICT");
  }
}

export class ValidationAppError extends AppError {
  constructor(message = "Validation failed") {
    super(message, 400, "VALIDATION_FAILED");
  }
}

export class TransitionError extends AppError {
  constructor(message = "Invalid status transition") {
    super(message, 422, "INVALID_TRANSITION");
  }
}
