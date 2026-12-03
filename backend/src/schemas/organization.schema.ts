import { BillingModel, OrganizationStatus, OrganizationType } from '@prisma/client';
import { z } from 'zod';
import { atLeastOneField, e164PhoneSchema, trimmedString } from './common.schema.js';

const organizationType = z.nativeEnum(OrganizationType);
const billingModel = z.nativeEnum(BillingModel);
const organizationStatus = z.nativeEnum(OrganizationStatus);

/** docs/openapi.yaml CreateOrganizationRequest. Type/billing consistency is checked in the service. */
export const createOrganizationSchema = z
  .object({
    name: trimmedString(2, 200),
    type: organizationType,
    billingModel,
  })
  .strict();

/** docs/openapi.yaml UpdateOrganizationRequest (minProperties: 1). */
export const updateOrganizationSchema = z
  .object({
    name: trimmedString(2, 200).optional(),
    type: organizationType.optional(),
    billingModel: billingModel.optional(),
    status: organizationStatus.optional(),
  })
  .strict()
  .refine(atLeastOneField, 'At least one field is required');

/** docs/openapi.yaml CreateAdminRequest. Username is normalized to lowercase. */
export const createAdminSchema = z
  .object({
    fullName: trimmedString(2, 200),
    username: z
      .string()
      .trim()
      .min(3)
      .max(64)
      .regex(/^[A-Za-z0-9._-]+$/, 'Only letters, digits, dot, underscore and hyphen')
      .transform((value) => value.toLowerCase()),
    phoneNumber: e164PhoneSchema,
    password: z.string().min(12).max(128),
  })
  .strict();

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
export type CreateAdminInput = z.infer<typeof createAdminSchema>;
