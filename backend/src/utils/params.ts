import type { Request } from 'express';
import { idSchema } from '../schemas/common.schema.js';
import { notFound } from './errors.js';

/** A malformed id cannot name an existing resource, so it is reported as NOT_FOUND (contract has no 400 here). */
export function parseIdParam(req: Request, name = 'id'): string {
  const result = idSchema.safeParse(req.params[name]);
  if (!result.success) throw notFound();
  return result.data;
}
