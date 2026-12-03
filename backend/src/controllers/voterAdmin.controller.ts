import type { Request, Response } from 'express';
import { getAuth, getTenantId } from '../middleware/authorize.js';
import { sendCredentialsSchema } from '../schemas/voter.schema.js';
import * as credentialService from '../services/credential.service.js';
import * as voterService from '../services/voter.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { validationError } from '../utils/errors.js';
import { parseIdParam } from '../utils/params.js';

export async function listVoters(req: Request, res: Response): Promise<void> {
  const electionId = parseIdParam(req);
  sendSuccess(res, { voters: await voterService.listVoters(getTenantId(req), electionId) });
}

export async function importVoters(req: Request, res: Response): Promise<void> {
  const electionId = parseIdParam(req);
  if (!req.file) throw validationError('file', 'An .xlsx file is required in the field "file"');
  const result = await voterService.importVoters(
    getAuth(req).userId,
    getTenantId(req),
    electionId,
    req.file,
  );
  sendSuccess(res, result);
}

export async function sendCredentials(req: Request, res: Response): Promise<void> {
  const electionId = parseIdParam(req);
  const input = sendCredentialsSchema.parse(req.body ?? {});
  const result = await credentialService.sendCredentials(
    getAuth(req).userId,
    getTenantId(req),
    electionId,
    input,
  );
  sendSuccess(res, result);
}

export async function resetPassword(req: Request, res: Response): Promise<void> {
  const voterId = parseIdParam(req);
  const result = await credentialService.resetVoterPassword(
    getAuth(req).userId,
    getTenantId(req),
    voterId,
  );
  sendSuccess(res, result);
}
