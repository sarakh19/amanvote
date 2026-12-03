import type { Request, Response } from 'express';
import { getAuth, getTenantId } from '../middleware/authorize.js';
import { castVoteSchema } from '../schemas/voter.schema.js';
import { getVoterResults } from '../services/results.service.js';
import * as votingService from '../services/voting.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parseIdParam } from '../utils/params.js';

export async function listCurrentElections(req: Request, res: Response): Promise<void> {
  const elections = await votingService.listEligibleElections(
    getAuth(req).userId,
    getTenantId(req),
  );
  sendSuccess(res, { elections });
}

export async function listCandidates(req: Request, res: Response): Promise<void> {
  const electionId = parseIdParam(req);
  const candidates = await votingService.listCandidatesForVoter(
    getAuth(req).userId,
    getTenantId(req),
    electionId,
  );
  sendSuccess(res, { candidates });
}

export async function getVoteStatus(req: Request, res: Response): Promise<void> {
  const electionId = parseIdParam(req);
  sendSuccess(
    res,
    await votingService.getVoteStatus(getAuth(req).userId, getTenantId(req), electionId),
  );
}

export async function castVote(req: Request, res: Response): Promise<void> {
  const electionId = parseIdParam(req);
  const { candidateId } = castVoteSchema.parse(req.body);
  sendSuccess(
    res,
    await votingService.castVote(getAuth(req).userId, getTenantId(req), electionId, candidateId),
  );
}

export async function getResults(req: Request, res: Response): Promise<void> {
  const electionId = parseIdParam(req);
  sendSuccess(res, await getVoterResults(getAuth(req).userId, getTenantId(req), electionId));
}
