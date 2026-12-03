import { Router } from 'express';
import { adminRouter } from './admin.routes.js';
import { authRouter } from './auth.routes.js';
import { healthRouter } from './health.routes.js';
import { superAdminRouter } from './superAdmin.routes.js';
import { voterRouter } from './voter.routes.js';

/**
 * Mounted at /api. Feature routers declare full /api-relative paths and attach authentication per
 * route, so unknown paths still reach notFound (404) rather than an auth check.
 */
export const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use(authRouter);
apiRouter.use(superAdminRouter);
apiRouter.use(adminRouter);
apiRouter.use(voterRouter);
