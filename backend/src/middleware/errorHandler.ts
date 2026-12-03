import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';
import { sendError } from '../utils/apiResponse.js';

interface HttpLikeError {
  status?: number;
  statusCode?: number;
  type?: string;
}

/** Final error handler. Never echoes stack traces, request bodies or secrets to clients or logs. */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (res.headersSent) return;

  if (err instanceof AppError) {
    const retryAfter = err.details?.retryAfterSeconds;
    if (err.status === 429 && typeof retryAfter === 'number') {
      res.set('Retry-After', String(retryAfter));
    }
    sendError(res, err.status, err.code, err.message, err.details);
    return;
  }

  if (err instanceof ZodError) {
    sendError(res, 400, 'VALIDATION_ERROR', 'Request validation failed', {
      issues: err.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    });
    return;
  }

  const httpErr = (typeof err === 'object' && err !== null ? err : {}) as HttpLikeError;
  if (httpErr.type === 'entity.too.large') {
    sendError(res, 413, 'VALIDATION_ERROR', 'Request body too large');
    return;
  }
  if (httpErr.type === 'entity.parse.failed') {
    sendError(res, 400, 'VALIDATION_ERROR', 'Malformed JSON body');
    return;
  }

  console.error('[error] unhandled', err instanceof Error ? err.name : typeof err);
  sendError(res, 500, 'INTERNAL_ERROR', 'Internal server error');
}
