import type { Response } from 'express';
import type { ErrorCode } from './errorCodes.js';

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiError {
  success: false;
  error: { code: ErrorCode; message: string; details?: Record<string, unknown> };
}

export function sendSuccess<T>(res: Response, data: T, status = 200): Response<ApiSuccess<T>> {
  return res.status(status).json({ success: true, data });
}

export function sendError(
  res: Response,
  status: number,
  code: ErrorCode,
  message: string,
  details?: Record<string, unknown>,
): Response<ApiError> {
  const error: ApiError['error'] = details ? { code, message, details } : { code, message };
  return res.status(status).json({ success: false, error });
}
