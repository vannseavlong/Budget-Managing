import { Request, Response } from 'express';
import { getSystemStatus } from '../../services/admin/system';

/**
 * GET /api/v1/admin/system: server uptime/version and which integrations
 * are configured (booleans only). Does not touch Google Sheets, so it still
 * answers when the registry read is failing.
 */
export function getSystem(_req: Request, res: Response): void {
  res.status(200).json({ success: true, data: getSystemStatus() });
}
