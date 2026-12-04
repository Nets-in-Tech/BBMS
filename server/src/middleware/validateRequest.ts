import type { NextFunction, Request, Response } from 'express';
import { ZodError, type ZodType } from 'zod';
import { ValidationError, type ValidationIssue } from '../utils/errors.js';

export interface RequestValidationSchemas {
  body?: ZodType<unknown>;
  query?: ZodType<unknown>;
  params?: ZodType<unknown>;
}

function isSchemaObject(
  input: ZodType<unknown> | RequestValidationSchemas,
): input is RequestValidationSchemas {
  return !('safeParseAsync' in input);
}

function formatZodIssues(error: ZodError, target: string): ValidationIssue[] {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? `${target}.${issue.path.join('.')}` : target,
    message: issue.message,
  }));
}

/**
 * Validates request body, query, and/or params against Zod schemas before controller execution.
 * Accepts either a single Zod schema (validating req.body) or an object of { body, query, params }.
 */
export function validateRequest(
  schemaOrMap: ZodType<unknown> | RequestValidationSchemas,
) {
  const schemas: RequestValidationSchemas = isSchemaObject(schemaOrMap)
    ? schemaOrMap
    : { body: schemaOrMap };

  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const issues: ValidationIssue[] = [];

      if (schemas.params) {
        const result = await schemas.params.safeParseAsync(req.params);
        if (!result.success) {
          issues.push(...formatZodIssues(result.error, 'params'));
        } else {
          req.params = result.data as typeof req.params;
        }
      }

      if (schemas.query) {
        const result = await schemas.query.safeParseAsync(req.query);
        if (!result.success) {
          issues.push(...formatZodIssues(result.error, 'query'));
        } else {
          req.query = result.data as typeof req.query;
        }
      }

      if (schemas.body) {
        const result = await schemas.body.safeParseAsync(req.body);
        if (!result.success) {
          issues.push(...formatZodIssues(result.error, 'body'));
        } else {
          req.body = result.data;
        }
      }

      if (issues.length > 0) {
        next(new ValidationError('Request validation failed', issues));
        return;
      }

      next();
    } catch (error: unknown) {
      next(error);
    }
  };
}
