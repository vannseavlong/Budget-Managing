import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { totalsFor } from './calc';
import {
  dayToTimestamp,
  entriesOf,
  findGoal,
  linkedTransaction,
  notFound,
  savingsTables,
  sendError,
  syncStatus,
} from './store';
import {
  LsdbRecord,
  toSavingsEntryResponse,
  toSavingsGoalResponse,
  updateSavingsEntrySchema,
} from './types';

/**
 * PUT /api/v1/savings/:id/entries/:entryId — edit amount, date or note.
 * The type can't change (delete and re-add instead). A linked expense gets
 * the same amount/date/note. 409 if the edit would leave the pot's
 * balance below 0.
 */
export async function updateSavingsEntry(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const body = updateSavingsEntrySchema.parse(req.body);
    const { goals, entries } = await savingsTables(user);

    const goal = await findGoal(goals, req.params.id);
    if (!goal) return notFound(res, 'Savings goal');
    const goalEntries = await entriesOf(entries, goal._id);
    const entry = goalEntries.find((e) => e._id === req.params.entryId);
    if (!entry) return notFound(res, 'Entry');

    const data: Record<string, unknown> = {};
    if (body.amount !== undefined) data.amount = body.amount;
    if (body.date !== undefined) data.date = body.date;
    if (body.note !== undefined) data.note = body.note || '';

    const updatedEntry: LsdbRecord = { ...entry, ...data };
    const allEntries = goalEntries.map((e) =>
      e._id === entry._id ? updatedEntry : e
    );
    if (totalsFor(allEntries).balance < 0) {
      res.status(409).json({
        success: false,
        message: 'This change would make the savings balance negative',
      });
      return;
    }

    await entries.update({ where: { _id: entry._id }, data });

    const linked = await linkedTransaction(user, entry);
    if (linked) {
      const txData: Record<string, unknown> = {};
      if (body.amount !== undefined) txData.amount = body.amount;
      if (body.date !== undefined) txData.date = dayToTimestamp(body.date);
      if (body.note !== undefined) txData.notes = body.note || '';
      await linked.table.update({
        where: { _id: linked.row._id },
        data: txData,
      });
    }

    const updatedGoal = await syncStatus(goals, goal, allEntries);

    res.status(200).json({
      success: true,
      data: {
        entry: toSavingsEntryResponse(updatedEntry),
        goal: toSavingsGoalResponse(updatedGoal, allEntries),
      },
      message: 'Savings entry updated successfully',
    });
  } catch (error) {
    sendError(res, error, 'Failed to update savings entry');
  }
}
