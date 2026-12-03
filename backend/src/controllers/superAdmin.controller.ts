import type { Request, Response } from 'express';
import { getAuth } from '../middleware/authorize.js';
import {
  createAdminSchema,
  createOrganizationSchema,
  updateOrganizationSchema,
} from '../schemas/organization.schema.js';
import * as organizationService from '../services/organization.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parseIdParam } from '../utils/params.js';

export async function getDashboard(_req: Request, res: Response): Promise<void> {
  sendSuccess(res, await organizationService.getSuperAdminDashboard());
}

export async function listOrganizations(_req: Request, res: Response): Promise<void> {
  sendSuccess(res, { organizations: await organizationService.listOrganizations() });
}

export async function createOrganization(req: Request, res: Response): Promise<void> {
  const input = createOrganizationSchema.parse(req.body);
  const organization = await organizationService.createOrganization(getAuth(req).userId, input);
  sendSuccess(res, { organization }, 201);
}

export async function updateOrganization(req: Request, res: Response): Promise<void> {
  const id = parseIdParam(req);
  const input = updateOrganizationSchema.parse(req.body);
  const organization = await organizationService.updateOrganization(getAuth(req).userId, id, input);
  sendSuccess(res, { organization });
}

export async function createOrganizationAdmin(req: Request, res: Response): Promise<void> {
  const id = parseIdParam(req);
  const input = createAdminSchema.parse(req.body);
  const admin = await organizationService.createOrganizationAdmin(getAuth(req).userId, id, input);
  sendSuccess(res, { admin }, 201);
}
