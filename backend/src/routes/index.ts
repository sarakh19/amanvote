import { Router } from 'express';
import { healthRouter } from './health.routes.js';

/** Mounted at /api. Feature routers (auth, super-admin, admin, voter) are added by the backend owner. */
export const apiRouter = Router();

apiRouter.use(healthRouter);
