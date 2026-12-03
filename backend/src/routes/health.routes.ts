import { Router } from 'express';
import { sendSuccess } from '../utils/apiResponse.js';

export const healthRouter = Router();

// Liveness only: does not claim database connectivity.
healthRouter.get('/health', (_req, res) => {
  sendSuccess(res, { status: 'ok', service: 'amanvote-backend' });
});
