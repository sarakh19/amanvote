import type { Request, Response } from 'express';
import { sendError } from '../utils/apiResponse.js';

export function notFound(_req: Request, res: Response): void {
  sendError(res, 404, 'NOT_FOUND', 'Resource not found');
}
