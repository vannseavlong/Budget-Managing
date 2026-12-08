import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { getUserTable } from '../../services/sheetDb/userContext';
import { logger } from '../../utils/logger';

/** DELETE /api/v1/plans/:id — hard delete (the table has no soft delete). */
export async function deletePlan(req: Request, res: Response): Promise<void> {
  try {
    const { email, spreadsheetId } = (req as AuthenticatedRequest).user!;
    const { id } = req.params;
    const plansTable = await getUserTable(
      email,
      spreadsheetId,
      'spending_plans'
    );

    const existing = await plansTable.findOne({ where: { _id: id } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Plan not found' });
      return;
    }

    await plansTable.delete({ where: { _id: id } });
    res.status(200).json({ success: true, message: 'Plan deleted' });
  } catch (error) {
    logger.error('Error deleting spending plan:', error);
    res
      .status(500)
      .json({ success: false, message: 'Failed to delete spending plan' });
  }
}
