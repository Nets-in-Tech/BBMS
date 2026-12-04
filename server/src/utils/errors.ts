export interface ValidationIssue {
  field: string;
  message: string;
}

/**
 * Base operational error handled by the Express error middleware.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;
  public readonly isOperational: boolean;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** 400 Bad Request for Zod validation or malformed payload errors. */
export class ValidationError extends AppError {
  constructor(message = 'Validation failed', details?: ValidationIssue[]) {
    super(400, 'VALIDATION_ERROR', message, details);
  }
}

/** 401 Unauthorized when authentication is missing, invalid, expired, or deactivated. */
export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(401, 'UNAUTHORIZED', message);
  }
}

/** 403 Forbidden when an authenticated user lacks the required role. */
export class ForbiddenError extends AppError {
  constructor(message = 'Insufficient permissions') {
    super(403, 'FORBIDDEN', message);
  }
}

/** 404 Not Found when a requested resource or route does not exist. */
export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(404, 'NOT_FOUND', message);
  }
}

/** 409 Conflict for duplicate resources, insufficient stock, or invalid state transitions. */
export class ConflictError extends AppError {
  constructor(message = 'Resource conflict', details?: unknown) {
    super(409, 'CONFLICT', message, details);
  }
}
