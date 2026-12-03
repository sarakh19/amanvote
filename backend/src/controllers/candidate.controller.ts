import type { Request, Response } from 'express';
import { getAuth, getTenantId } from '../middleware/authorize.js';
import { createCandidateSchema, updateCandidateSchema } from '../schemas/candidate.schema.js';
import * as candidateService from '../services/candidate.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parseIdParam } from '../utils/params.js';

export async function listCandidates(req: Request, res: Response): Promise<void> {
  const electionId = parseIdParam(req);
  sendSuccess(res, {
    candidates: await candidateService.listCandidates(getTenantId(req), electionId),
  });
}

export async function createCandidate(req: Request, res: Response): Promise<void> {
  const electionId = parseIdParam(req);
  const input = createCandidateSchema.parse(req.body);
  const candidate = await candidateService.createCandidate(
    getAuth(req).userId,
    getTenantId(req),
    electionId,
    input,
  );
  sendSuccess(res, { candidate }, 201);
}

export async function updateCandidate(req: Request, res: Response): Promise<void> {
  const candidateId = parseIdParam(req);
  const input = updateCandidateSchema.parse(req.body);
  const candidate = await candidateService.updateCandidate(
    getAuth(req).userId,
    getTenantId(req),
    candidateId,
    input,
  );
  sendSuccess(res, { candidate });
}

export async function deleteCandidate(req: Request, res: Response): Promise<void> {
  const candidateId = parseIdParam(req);
  await candidateService.deleteCandidate(getAuth(req).userId, getTenantId(req), candidateId);
  sendSuccess(res, { deleted: true });
}
