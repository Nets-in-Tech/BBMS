import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { AppError, NotFoundError } from '../utils/errors.js';

interface ErrorResponseBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

function sendErrorResponse(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details?: unknown,
): void {
  const payload: ErrorResponseBody = {
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
  };
  res.status(statusCode).json(payload);
}

/**
 * Catch-all handler for unmatched API routes.
 */
export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`));
}

/**
 * Centralized Express error middleware.
 * Translates operational and known database errors into safe JSON without leaking stack traces.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    sendErrorResponse(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
    sendErrorResponse(res, 400, 'BAD_JSON', 'Malformed JSON request body');
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      sendErrorResponse(res, 409, 'CONFLICT', 'A record with that unique value already exists');
      return;
    }
    if (err.code === 'P2025') {
      sendErrorResponse(res, 404, 'NOT_FOUND', 'Requested record was not found');
      return;
    }
  }

  if (process.env.NODE_ENV !== 'test' && process.env.NODE_ENV !== 'production') {
    console.error('Unhandled server error:', err);
  }

  sendErrorResponse(res, 500, 'INTERNAL_ERROR', 'Internal server error');
}
