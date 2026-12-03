import { Router } from 'express';
import * as candidateController from '../controllers/candidate.controller.js';
import * as electionController from '../controllers/election.controller.js';
import * as reportController from '../controllers/report.controller.js';
import * as voterAdminController from '../controllers/voterAdmin.controller.js';
import { onlyRoles } from '../middleware/authorize.js';
import { smsActionLimiter } from '../middleware/rateLimit.js';
import { uploadSingleFile } from '../middleware/upload.js';

/** ADMIN: own organization only (tenant from the token). */
export const adminRouter = Router();
const adminOnly = onlyRoles('ADMIN');

adminRouter.get('/admin/dashboard', ...adminOnly, reportController.getDashboard);

adminRouter.get('/admin/elections', ...adminOnly, electionController.listElections);
adminRouter.post('/admin/elections', ...adminOnly, electionController.createElection);
adminRouter.patch('/admin/elections/:id', ...adminOnly, electionController.updateElection);

adminRouter.get(
  '/admin/elections/:id/candidates',
  ...adminOnly,
  candidateController.listCandidates,
);
adminRouter.post(
  '/admin/elections/:id/candidates',
  ...adminOnly,
  candidateController.createCandidate,
);
adminRouter.patch('/admin/candidates/:id', ...adminOnly, candidateController.updateCandidate);
adminRouter.delete('/admin/candidates/:id', ...adminOnly, candidateController.deleteCandidate);

adminRouter.get('/admin/elections/:id/voters', ...adminOnly, voterAdminController.listVoters);
adminRouter.post(
  '/admin/elections/:id/voters/import',
  ...adminOnly,
  uploadSingleFile,
  voterAdminController.importVoters,
);
adminRouter.post(
  '/admin/elections/:id/voters/send-credentials',
  ...adminOnly,
  smsActionLimiter,
  voterAdminController.sendCredentials,
);
adminRouter.post(
  '/admin/voters/:id/reset-password',
  ...adminOnly,
  smsActionLimiter,
  voterAdminController.resetPassword,
);

adminRouter.get('/admin/elections/:id/export/all', ...adminOnly, reportController.exportAll);
adminRouter.get('/admin/elections/:id/export/voted', ...adminOnly, reportController.exportVoted);
adminRouter.get(
  '/admin/elections/:id/export/not-voted',
  ...adminOnly,
  reportController.exportNotVoted,
);
adminRouter.get('/admin/elections/:id/results', ...adminOnly, reportController.getResults);
