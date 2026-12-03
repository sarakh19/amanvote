import { Router } from 'express';
import * as votingController from '../controllers/voting.controller.js';
import { onlyRoles } from '../middleware/authorize.js';

/** VOTER: elections the voter is eligible for, in the voter's own organization (from the token). */
export const voterRouter = Router();
const voterOnly = onlyRoles('VOTER');

voterRouter.get('/elections/current', ...voterOnly, votingController.listCurrentElections);
voterRouter.get('/elections/:id/candidates', ...voterOnly, votingController.listCandidates);
voterRouter.get('/elections/:id/vote/status', ...voterOnly, votingController.getVoteStatus);
voterRouter.post('/elections/:id/vote', ...voterOnly, votingController.castVote);
voterRouter.get('/elections/:id/results', ...voterOnly, votingController.getResults);
