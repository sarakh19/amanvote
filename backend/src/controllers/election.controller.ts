import type { Request, Response } from 'express';
import { getAuth, getTenantId } from '../middleware/authorize.js';
import { createElectionSchema, updateElectionSchema } from '../schemas/election.schema.js';
import * as electionService from '../services/election.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parseIdParam } from '../utils/params.js';

export async function listElections(req: Request, res: Response): Promise<void> {
  sendSuccess(res, { elections: await electionService.listElections(getTenantId(req)) });
}

export async function createElection(req: Request, res: Response): Promise<void> {
  const input = createElectionSchema.parse(req.body);
  const election = await electionService.createElection(
    getAuth(req).userId,
    getTenantId(req),
    input,
  );
  sendSuccess(res, { election }, 201);
}

export async function updateElection(req: Request, res: Response): Promise<void> {
  const id = parseIdParam(req);
  const input = updateElectionSchema.parse(req.body);
  const election = await electionService.updateElection(
    getAuth(req).userId,
    getTenantId(req),
    id,
    input,
  );
  sendSuccess(res, { election });
}
