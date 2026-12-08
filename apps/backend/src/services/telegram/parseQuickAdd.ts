/**
 * Parses a quick-add message such as `coffee 3.5`, `3,50 coffee #food`
 * or `/add 12 lunch #food`.
 *
 * - The amount is the last token if it is a number, otherwise the first.
 * - `.` or `,` works as the decimal mark (`3,50`); `1,000` / `1,000.50`
 *   read as thousands separators. An optional `$` before or after is ignored.
 * - The first `#tag` names the category; other `#tags` are dropped.
 * - Everything else is the transaction name.
 */
export interface QuickAdd {
  amount: number;
  name: string;
  tag?: string;
}

export type QuickAddError = 'empty' | 'no-amount' | 'bad-amount' | 'no-name';

export type QuickAddResult =
  { ok: true; value: QuickAdd } | { ok: false; error: QuickAddError };

export const MAX_AMOUNT = 1_000_000_000;
export const MAX_NAME_LENGTH = 100;

const ADD_COMMAND = /^\/add(@\w+)?(\s+|$)/i;
const NUMBER_LIKE = /^\$?[-+]?[\d.,]+\$?$/;

export function isAddCommand(text: string): boolean {
  return ADD_COMMAND.test(text.trim());
}

function parseAmount(token: string): number | null {
  const raw = token.replace(/^\$|\$$/g, '');
  let normalized: string;
  if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(raw)) {
    normalized = raw.replace(/,/g, ''); // 1,000 or 1,000.50
  } else if (/^\d+([.,]\d{1,2})?$/.test(raw)) {
    normalized = raw.replace(',', '.'); // 3.5 or 3,50
  } else {
    return null;
  }
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

export function parseQuickAdd(input: string): QuickAddResult {
  const text = input.trim().replace(ADD_COMMAND, '').trim();
  if (!text) return { ok: false, error: 'empty' };

  const tokens = text.split(/\s+/);
  let tag: string | undefined;
  const words: string[] = [];
  for (const token of tokens) {
    if (token.startsWith('#') && token.length > 1) {
      tag ??= token.slice(1);
    } else {
      words.push(token);
    }
  }

  let amountIndex = -1;
  if (words.length && NUMBER_LIKE.test(words[words.length - 1])) {
    amountIndex = words.length - 1;
  } else if (words.length && NUMBER_LIKE.test(words[0])) {
    amountIndex = 0;
  }
  if (amountIndex === -1) return { ok: false, error: 'no-amount' };

  const amount = parseAmount(words[amountIndex]);
  if (amount === null || amount <= 0 || amount > MAX_AMOUNT) {
    return { ok: false, error: 'bad-amount' };
  }

  // Cut by code point so an emoji at the limit is not split in half.
  const name = Array.from(words.filter((_, i) => i !== amountIndex).join(' '))
    .slice(0, MAX_NAME_LENGTH)
    .join('')
    .trim();
  if (!name) return { ok: false, error: 'no-name' };

  return { ok: true, value: { amount, name, ...(tag ? { tag } : {}) } };
}
