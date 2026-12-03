import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { IMPORT_MAX_FILE_BYTES } from '../config/security.js';
import { AppError } from '../utils/AppError.js';
import { validationError } from '../utils/errors.js';

/**
 * Single in-memory upload in field "file" (multipart/form-data). Nothing is written to disk.
 * Place after authenticate/requireRole so anonymous requests are never parsed.
 */
const singleFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: IMPORT_MAX_FILE_BYTES, files: 1, fields: 0, parts: 1 },
}).single('file');

export function uploadSingleFile(req: Request, res: Response, next: NextFunction): void {
  singleFile(req, res, (error: unknown) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return next(
          new AppError(413, 'VALIDATION_ERROR', 'File too large', {
            issues: [{ path: 'file', message: `Maximum size is ${IMPORT_MAX_FILE_BYTES} bytes` }],
          }),
        );
      }
      return next(validationError('file', 'Send exactly one file in the multipart field "file"'));
    }
    next(error);
  });
}
