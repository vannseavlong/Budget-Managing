import {
  isAddCommand,
  parseQuickAdd,
} from '../src/services/telegram/parseQuickAdd';
import { resolveCategory } from '../src/services/telegram/resolveCategory';
import { isAuthenticWebhook } from '../src/services/telegram/webhookSecret';

const ok = (text: string) => {
  const r = parseQuickAdd(text);
  if (!r.ok) throw new Error(`expected ok for "${text}", got ${r.error}`);
  return r.value;
};
const err = (text: string) => {
  const r = parseQuickAdd(text);
  if (r.ok) throw new Error(`expected error for "${text}"`);
  return r.error;
};

describe('parseQuickAdd', () => {
  it('takes the amount from the end or the start', () => {
    expect(ok('coffee 3.5')).toEqual({ amount: 3.5, name: 'coffee' });
    expect(ok('3.5 coffee')).toEqual({ amount: 3.5, name: 'coffee' });
    expect(ok('iced latte large 4')).toEqual({
      amount: 4,
      name: 'iced latte large',
    });
  });

  it('prefers the last number when both ends are numbers', () => {
    expect(ok('2 coffees 7')).toEqual({ amount: 7, name: '2 coffees' });
  });

  it('accepts comma decimals, thousands separators and $', () => {
    expect(ok('lunch 3,50').amount).toBe(3.5);
    expect(ok('rent 1,000').amount).toBe(1000);
    expect(ok('rent 1,250.75').amount).toBe(1250.75);
    expect(ok('$12 lunch').amount).toBe(12);
    expect(ok('lunch 12$').amount).toBe(12);
  });

  it('reads the first #tag as the category and drops others', () => {
    expect(ok('12 lunch #food #work')).toEqual({
      amount: 12,
      name: 'lunch',
      tag: 'food',
    });
    expect(ok('#food lunch 12').tag).toBe('food');
  });

  it('handles the /add command, with or without bot name', () => {
    expect(ok('/add 12 lunch #food')).toEqual({
      amount: 12,
      name: 'lunch',
      tag: 'food',
    });
    expect(ok('/add@BudgetBot coffee 2').name).toBe('coffee');
    expect(isAddCommand('/add 1 x')).toBe(true);
    expect(isAddCommand('/addition')).toBe(false);
    expect(err('/add')).toBe('empty');
  });

  it('rejects missing, zero, negative and malformed amounts', () => {
    expect(err('coffee')).toBe('no-amount');
    expect(err('coffee 0')).toBe('bad-amount');
    expect(err('coffee -5')).toBe('bad-amount');
    expect(err('coffee 1.2.3')).toBe('bad-amount');
    expect(err('coffee 3.555')).toBe('bad-amount');
    expect(err('coffee 99999999999')).toBe('bad-amount');
  });

  it('needs a name', () => {
    expect(err('12')).toBe('no-name');
    expect(err('12 #food')).toBe('no-name');
    expect(err('   ')).toBe('empty');
  });

  it('caps very long names without splitting an emoji', () => {
    expect(ok(`${'x'.repeat(300)} 5`).name).toHaveLength(100);
    const name = ok(`${'x'.repeat(99)}😀😀 5`).name;
    expect(Array.from(name)).toHaveLength(100);
    expect(name.endsWith('😀')).toBe(true);
  });
});

describe('resolveCategory', () => {
  const food = { _id: 'c1', name: 'Food & Drinks', emoji: '🍔' };
  const fun = { _id: 'c2', name: 'Fun' };
  const fuel = { _id: 'c3', name: 'Fuel' };
  const cats = [food, fun, fuel];

  it('matches a tag exactly or as a unique prefix', () => {
    expect(resolveCategory({ name: 'x', tag: 'FUN' }, cats, [])).toMatchObject({
      category: fun,
      matchedBy: 'tag',
    });
    expect(resolveCategory({ name: 'x', tag: 'food' }, cats, [])).toMatchObject(
      { category: food, matchedBy: 'tag' }
    );
  });

  it('falls back when a tag is ambiguous or unknown, and says so', () => {
    // "fu" prefixes both Fun and Fuel.
    const r = resolveCategory({ name: 'x', tag: 'fu' }, cats, []);
    expect(r).toMatchObject({ matchedBy: 'first', tagNotFound: true });
  });

  it('reuses the category of the latest transaction with the same name', () => {
    const txs = [
      { name: 'Coffee', category_id: 'c2', date: '2026-11-01T00:00:00Z' },
      { name: 'coffee', category_id: 'c1', date: '2026-12-01T00:00:00Z' },
    ];
    expect(resolveCategory({ name: 'COFFEE' }, cats, txs)).toMatchObject({
      category: food,
      matchedBy: 'history',
    });
  });

  it('ignores history pointing at a deleted category', () => {
    const txs = [
      { name: 'coffee', category_id: 'gone', date: '2026-12-01T00:00:00Z' },
      { name: 'bus', category_id: 'c3', date: '2026-12-02T00:00:00Z' },
    ];
    expect(resolveCategory({ name: 'coffee' }, cats, txs)).toMatchObject({
      category: fuel,
      matchedBy: 'most-used',
    });
  });

  it('uses the first category by name with no history, null with none', () => {
    expect(resolveCategory({ name: 'x' }, cats, [])?.category).toBe(food);
    expect(resolveCategory({ name: 'x' }, [], [])).toBeNull();
  });
});

describe('isAuthenticWebhook', () => {
  it('requires the exact secret when one is set', () => {
    expect(isAuthenticWebhook('s3cret', 's3cret', true)).toBe(true);
    expect(isAuthenticWebhook('s3cre', 's3cret', true)).toBe(false);
    expect(isAuthenticWebhook(undefined, 's3cret', false)).toBe(false);
    expect(isAuthenticWebhook(['s3cret'], 's3cret', true)).toBe(false);
  });

  it('rejects everything in production when no secret is configured', () => {
    expect(isAuthenticWebhook('anything', undefined, true)).toBe(false);
    expect(isAuthenticWebhook(undefined, undefined, false)).toBe(true);
  });
});
