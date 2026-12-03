import { Router } from 'express';
import * as candidateController from '../controllers/candidate.controller.js';
import * as electionController from '../controllers/election.controller.js';
import { onlyRoles } from '../middleware/authorize.js';

/** ADMIN: own organization only (tenant from the token). Phase 1: elections and candidates. */
export const adminRouter = Router();
const adminOnly = onlyRoles('ADMIN');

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
