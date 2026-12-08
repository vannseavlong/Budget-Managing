import { getUserTable } from './sheetDb/userContext';

/**
 * The "count as spending" expenses that savings entries and debt payments
 * create (`transactions.source` = 'savings' | 'debt', `source_id` = the
 * entry/payment id). Shared so the back-link checks and deletes behave the
 * same for both.
 */
export type LinkedSource = 'savings' | 'debt';

export interface SheetUser {
  email: string;
  spreadsheetId: string;
}

type Table = Awaited<ReturnType<typeof getUserTable>>;
type Row = Record<string, unknown> & { _id: string };

/** Names compare equal ignoring case and surrounding spaces. */
export const sameName = (a: unknown, b: string): boolean =>
  String(a ?? '')
    .trim()
    .toLowerCase() === b.trim().toLowerCase();

/**
 * The user's own category with this name (any case), created on first use.
 */
export async function ensureCategory(
  user: SheetUser,
  category: { name: string; emoji: string }
): Promise<{ _id: string; name: string }> {
  const categories = await getUserTable(
    user.email,
    user.spreadsheetId,
    'categories'
  );
  const all = (await categories.findMany({})) as Row[];
  const existing = all.find((c) => sameName(c.name, category.name));
  if (existing) return { _id: existing._id, name: String(existing.name) };

  const created = (await categories.create({
    name: category.name,
    emoji: category.emoji,
  })) as Row;
  return { _id: created._id, name: category.name };
}

/**
 * The linked expense of an entry/payment, only if it still is one: a
 * transaction it created (`source`, `source_id` = its id). Guards against a
 * hand-edited `transaction_id` cell pointing at an unrelated transaction.
 */
export async function linkedTransaction(
  user: SheetUser,
  source: LinkedSource,
  owner: Row
): Promise<{ table: Table; row: Row } | null> {
  const transactionId = owner.transaction_id;
  if (!transactionId) return null;
  const table = await getUserTable(
    user.email,
    user.spreadsheetId,
    'transactions'
  );
  const row = (await table.findOne({
    where: { _id: String(transactionId) },
  })) as Row | null;
  if (!row || row.source !== source || row.source_id !== owner._id) {
    return null;
  }
  return { table, row };
}

/**
 * Every expense an entry/payment created, found by its back-link rather
 * than its `transaction_id`, so it also catches one appended by a create
 * whose response never arrived. Returns how many were deleted.
 */
export async function deleteLinkedExpenses(
  user: SheetUser,
  source: LinkedSource,
  sourceId: string
): Promise<number> {
  const table = await getUserTable(
    user.email,
    user.spreadsheetId,
    'transactions'
  );
  const rows = (await table.findMany({
    where: { source, source_id: sourceId },
  })) as Row[];
  for (const row of rows) await table.delete({ where: { _id: row._id } });
  return rows.length;
}
