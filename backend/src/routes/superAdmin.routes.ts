import { Router } from 'express';
import * as superAdminController from '../controllers/superAdmin.controller.js';
import { onlyRoles } from '../middleware/authorize.js';

/** SUPER_ADMIN: organization-level data only (no election, voter, ballot or result routes). */
export const superAdminRouter = Router();
const superAdminOnly = onlyRoles('SUPER_ADMIN');

superAdminRouter.get(
  '/super-admin/dashboard',
  ...superAdminOnly,
  superAdminController.getDashboard,
);
superAdminRouter.get(
  '/super-admin/organizations',
  ...superAdminOnly,
  superAdminController.listOrganizations,
);
superAdminRouter.post(
  '/super-admin/organizations',
  ...superAdminOnly,
  superAdminController.createOrganization,
);
superAdminRouter.patch(
  '/super-admin/organizations/:id',
  ...superAdminOnly,
  superAdminController.updateOrganization,
);
superAdminRouter.post(
  '/super-admin/organizations/:id/admins',
  ...superAdminOnly,
  superAdminController.createOrganizationAdmin,
);
