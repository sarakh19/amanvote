import type { Request, Response } from 'express';
import { getAuth, getTenantId } from '../middleware/authorize.js';
import { dashboardQuerySchema } from '../schemas/voter.schema.js';
import { getAdminDashboard } from '../services/dashboard.service.js';
import { exportVoters, XLSX_CONTENT_TYPE, type ExportFilter } from '../services/export.service.js';
import { getAdminResults } from '../services/results.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parseIdParam } from '../utils/params.js';

export async function getDashboard(req: Request, res: Response): Promise<void> {
  const { electionId } = dashboardQuerySchema.parse(req.query);
  sendSuccess(res, await getAdminDashboard(getTenantId(req), electionId));
}

export async function getResults(req: Request, res: Response): Promise<void> {
  const electionId = parseIdParam(req);
  sendSuccess(res, await getAdminResults(getTenantId(req), electionId));
}

/** Binary XLSX download (no JSON envelope). */
function exportHandler(filter: ExportFilter) {
  return async (req: Request, res: Response): Promise<void> => {
    const electionId = parseIdParam(req);
    const { filename, content } = await exportVoters(
      getAuth(req).userId,
      getTenantId(req),
      electionId,
      filter,
    );
    res
      .status(200)
      .set({
        'Content-Type': XLSX_CONTENT_TYPE,
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(content.length),
        'Cache-Control': 'no-store',
      })
      .send(content);
  };
}

export const exportAll = exportHandler('all');
export const exportVoted = exportHandler('voted');
export const exportNotVoted = exportHandler('not-voted');
