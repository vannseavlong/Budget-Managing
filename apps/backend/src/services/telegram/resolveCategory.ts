/**
 * Picks the category for a quick-add transaction:
 * 1. `#tag` that matches a category name (ignoring case, spaces and
 *    symbols), exactly or as the unique prefix (`#food` → "Food & Drinks");
 * 2. else the category of the most recent transaction with the same name;
 * 3. else the user's most-used category;
 * 4. else the first category by name.
 * Returns null only when the user has no categories at all.
 */
export interface CategoryRow {
  _id: string;
  name: string;
  emoji?: string;
}

export interface TransactionRow {
  name?: unknown;
  category_id?: unknown;
  date?: unknown;
  _created_at?: unknown;
}

export type CategoryMatch = 'tag' | 'history' | 'most-used' | 'first';

export interface ResolvedCategory {
  category: CategoryRow;
  matchedBy: CategoryMatch;
  /** True when a #tag was given but no category matched it. */
  tagNotFound: boolean;
}

const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export function sortCategories(categories: CategoryRow[]): CategoryRow[] {
  return [...categories].sort((a, b) =>
    String(a.name).localeCompare(String(b.name))
  );
}

function matchTag(tag: string, categories: CategoryRow[]): CategoryRow | null {
  const wanted = normalize(tag);
  if (!wanted) return null;
  const exact = categories.find((c) => normalize(String(c.name)) === wanted);
  if (exact) return exact;
  const prefixed = categories.filter((c) =>
    normalize(String(c.name)).startsWith(wanted)
  );
  return prefixed.length === 1 ? prefixed[0] : null;
}

function timeOf(t: TransactionRow): number {
  const value = Date.parse(String(t.date ?? t._created_at ?? ''));
  return Number.isNaN(value) ? 0 : value;
}

export function resolveCategory(
  input: { name: string; tag?: string },
  categories: CategoryRow[],
  transactions: TransactionRow[]
): ResolvedCategory | null {
  if (categories.length === 0) return null;
  const byId = new Map(categories.map((c) => [String(c._id), c]));

  if (input.tag) {
    const tagged = matchTag(input.tag, categories);
    if (tagged)
      return { category: tagged, matchedBy: 'tag', tagNotFound: false };
  }
  const tagNotFound = Boolean(input.tag);

  const sameName = transactions
    .filter(
      (t) =>
        String(t.name ?? '')
          .trim()
          .toLowerCase() === input.name.trim().toLowerCase() &&
        byId.has(String(t.category_id))
    )
    .sort((a, b) => timeOf(b) - timeOf(a));
  if (sameName.length) {
    return {
      category: byId.get(String(sameName[0].category_id))!,
      matchedBy: 'history',
      tagNotFound,
    };
  }

  const counts = new Map<string, number>();
  for (const t of transactions) {
    const id = String(t.category_id);
    if (byId.has(id)) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  if (counts.size) {
    const [topId] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    return { category: byId.get(topId)!, matchedBy: 'most-used', tagNotFound };
  }

  return {
    category: sortCategories(categories)[0],
    matchedBy: 'first',
    tagNotFound,
  };
}
