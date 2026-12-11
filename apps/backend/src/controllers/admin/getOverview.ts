import { Request, Response } from 'express';
import { getAdminOverview } from '../../services/admin/overview';
import { logger } from '../../utils/logger';

/**
 * GET /api/v1/admin/overview: aggregate counts only (activity buckets,
 * signups per month, sign-in methods, Telegram links, email verification).
 * Never add per-user rows or registry fields here, see
 * docs/BACKEND_REBUILD_PLAN.md §4.7. `registryReadMs` is how long the admin
 * registry read took, which doubles as a Sheets health signal.
 */
export async function getOverview(_req: Request, res: Response): Promise<void> {
  const started = Date.now();
  try {
    const overview = await getAdminOverview();
    res.status(200).json({
      success: true,
      data: { ...overview, registryReadMs: Date.now() - started },
    });
  } catch (error) {
    logger.error('Error fetching admin overview:', error);
    res.status(500).json({
      success: false,
      message:
        error instanceof Error
          ? error.message
          : 'Failed to fetch admin overview',
    });
  }
}
