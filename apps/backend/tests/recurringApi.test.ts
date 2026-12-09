// G4 "run it": real router + controllers over HTTP (supertest), auth stubbed,
// each user's sheet replaced by in-memory tables that behave like lsdb
// (soft delete on rules/transactions, hard delete on categories).
jest.mock('longcelot-sheet-db', () => ({
  ValidationError: class ValidationError extends Error {},
}));

let currentUser = { email: 'a@x.io', spreadsheetId: 'sheetA' };
let userCounter = 0;
jest.mock('../src/middleware/auth', () => ({
  authenticateToken: (req: any, _res: any, next: () => void) => {
    req.user = currentUser;
    next();
  },
}));
jest.mock('../src/middleware/warmCache', () => ({
  warmCache: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
const logged: unknown[][] = [];
jest.mock('../src/utils/logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn((...a: unknown[]) => logged.push(a)),
    error: jest.fn((...a: unknown[]) => logged.push(a)),
  },
}));
const scheduleGoalAlerts = jest.fn(async (..._a: unknown[]) => undefined);
jest.mock('../src/services/goals/checkGoalAlerts', () => ({
  scheduleGoalAlerts: (...a: unknown[]) => scheduleGoalAlerts(...a),
}));

type Row = Record<string, any>;
const sheets: Record<string, Record<string, Row[]>> = {};
let nextId = 1;
const fail = {
  /** createMany call number (1-based) that throws. */
  createManyCall: null as number | null,
  /** Rule updates throw. */
  ruleUpdate: false,
};
let createManyCalls = 0;
let readDelayMs = 0;
const softDeleted = (name: string) => name !== 'categories';
const matches = (row: Row, where: Row = {}) =>
  Object.entries(where).every(([k, v]) => row[k] === v);

function makeTable(sheet: string, name: string) {
  const rows = () => ((sheets[sheet] ??= {})[name] ??= []);
  const visible = (includeDeleted?: boolean) =>
    rows().filter(
      (r) => includeDeleted || !softDeleted(name) || !r._deleted_at
    );
  const insert = (data: Row) => {
    const row = {
      _id: `${name.slice(0, 3)}${nextId++}`,
      _created_at: new Date(Date.UTC(2026, 0, 1, 0, 0, nextId)).toISOString(),
      ...data,
    };
    rows().push(row);
    return { ...row };
  };
  return {
    findMany: jest.fn(
      async (opts: { where?: Row; includeDeleted?: boolean } = {}) => {
        const result = visible(opts.includeDeleted)
          .filter((r) => matches(r, opts.where))
          .map((r) => ({ ...r }));
        if (readDelayMs) await new Promise((r) => setTimeout(r, readDelayMs));
        return result;
      }
    ),
    findOne: jest.fn(async ({ where }: { where: Row }) => {
      const row = visible().find((r) => matches(r, where));
      if (readDelayMs) await new Promise((r) => setTimeout(r, readDelayMs));
      return row ? { ...row } : null;
    }),
    create: jest.fn(async (data: Row) => insert(data)),
    createMany: jest.fn(async (records: Row[], opts?: Row) => {
      createManyCalls += 1;
      expect(opts).toEqual({ skipFKValidation: true });
      if (fail.createManyCall === createManyCalls) {
        throw Object.assign(new Error('quota exceeded'), {
          config: { headers: { Authorization: 'Bearer secret' } },
        });
      }
      return records.map(insert);
    }),
    update: jest.fn(async ({ where, data }: { where: Row; data: Row }) => {
      if (fail.ruleUpdate && name === 'recurring_transactions')
        throw new Error('update failed');
      // Like lsdb: soft-deleted rows match too.
      const hit = rows().filter((r) => matches(r, where));
      for (const row of hit) Object.assign(row, data);
      return hit.length;
    }),
    delete: jest.fn(async ({ where }: { where: Row }) => {
      const hit = rows().filter((r) => matches(r, where));
      if (softDeleted(name)) for (const row of hit) row._deleted_at = 'now';
      else sheets[sheet][name] = rows().filter((r) => !hit.includes(r));
      return hit.length;
    }),
  };
}

jest.mock('../src/services/sheetDb/userContext', () => ({
  getUserTable: jest.fn(async (_e: string, sheet: string, name: string) =>
    makeTable(sheet, name)
  ),
}));

import express from 'express';
import request from 'supertest';
import recurringRoutes from '../src/routes/recurring';
import transactionsRoutes from '../src/routes/transactions';
import {
  MAX_OCCURRENCES_PER_RULE,
  MAX_OCCURRENCES_PER_RUN,
  MAX_RULES_PER_USER,
} from '../src/controllers/recurring';

const app = express();
app.use(express.json());
app.use('/api/v1/recurring', recurringRoutes);
app.use('/api/v1/transactions', transactionsRoutes);

const NOW = new Date('2026-12-08T09:00:00.000Z');
const api = '/api/v1/recurring';
const create = (body: Row) => request(app).post(api).send(body);
const run = () => request(app).post(`${api}/run`).send();
const txs = (sheet = 'sheetA') =>
  (sheets[sheet]?.transactions ?? []).filter((t) => !t._deleted_at);
const ruleRow = (id: string) =>
  sheets.sheetA.recurring_transactions.find((r) => r._id === id)!;
/** A rule row written straight to the sheet (bypasses request validation). */
const seedRule = (data: Row) => {
  const row = {
    _id: `seed${nextId++}`,
    _created_at: new Date(Date.UTC(2025, 0, 1, 0, 0, nextId)).toISOString(),
    name: 'Seeded',
    amount: 10,
    category_id: 'c1',
    category_name: 'Food',
    frequency: 'weekly',
    start_date: '2026-12-01',
    end_date: null,
    active: true,
    last_generated_date: null,
    notes: null,
    ...data,
  };
  ((sheets.sheetA ??= {}).recurring_transactions ??= []).push(row);
  return row;
};
const rent = (over: Row = {}) => ({
  name: 'Rent',
  amount: 1200,
  category_id: 'c1',
  frequency: 'monthly',
  start_date: '2026-10-31',
  ...over,
});

beforeAll(() => {
  jest.useFakeTimers({
    now: NOW,
    doNotFake: [
      'nextTick',
      'setImmediate',
      'clearImmediate',
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'queueMicrotask',
      'hrtime',
      'performance',
    ],
  });
});
afterAll(() => jest.useRealTimers());

beforeEach(() => {
  for (const k of Object.keys(sheets)) delete sheets[k];
  sheets.sheetA = {
    categories: [
      { _id: 'c1', name: 'Housing' },
      { _id: 'c2', name: 'Subscriptions' },
    ],
  };
  sheets.sheetB = { categories: [{ _id: 'cB', name: 'Theirs' }] };
  // A fresh email per test keeps the per-user limiter out of the way.
  userCounter += 1;
  currentUser = { email: `a${userCounter}@x.io`, spreadsheetId: 'sheetA' };
  nextId = 1;
  fail.createManyCall = null;
  fail.ruleUpdate = false;
  createManyCalls = 0;
  readDelayMs = 0;
  logged.length = 0;
  scheduleGoalAlerts.mockClear();
});

describe('rules CRUD', () => {
  it('creates, lists, reads, updates and deletes a rule', async () => {
    const created = await create(
      rent({ category_name: 'Spoofed', notes: ' monthly ' })
    );
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      name: 'Rent',
      amount: 1200,
      category_id: 'c1',
      category_name: 'Housing',
      frequency: 'monthly',
      start_date: '2026-10-31',
      end_date: null,
      active: true,
      last_generated_date: null,
      notes: 'monthly',
      next_date: '2026-10-31',
    });
    const id = created.body.data.id;

    await create(rent({ name: 'apple tv', category_id: 'c2' }));
    const list = await request(app).get(api);
    expect(list.body.data.map((r: Row) => r.name)).toEqual([
      'apple tv',
      'Rent',
    ]);

    expect((await request(app).get(`${api}/${id}`)).body.data.id).toBe(id);

    const updated = await request(app)
      .put(`${api}/${id}`)
      .send({ amount: 1250.555, category_id: 'c2', end_date: '2027-06-30' });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({
      amount: 1250.56,
      category_name: 'Subscriptions',
      end_date: '2027-06-30',
    });
    const cleared = await request(app)
      .put(`${api}/${id}`)
      .send({ end_date: null, notes: null });
    expect(cleared.body.data).toMatchObject({ end_date: null, notes: null });

    const del = await request(app).delete(`${api}/${id}`);
    expect(del.body.data).toEqual({ id });
    expect((await request(app).get(`${api}/${id}`)).status).toBe(404);
  });

  it('validates input', async () => {
    const bad = [
      rent({ amount: 0 }),
      rent({ amount: -5 }),
      rent({ amount: '12' }),
      rent({ name: '  ' }),
      rent({ name: 'x'.repeat(101) }),
      rent({ frequency: 'daily' }),
      rent({ start_date: '2026-02-30' }),
      rent({ start_date: '2025-12-06' }), // > 366 days ago
      rent({ start_date: '2027-12-10' }), // > 366 days ahead
      rent({ end_date: '2026-10-30' }),
      rent({ notes: 'x'.repeat(501) }),
      rent({ category_id: '' }),
    ];
    for (const body of bad) {
      const res = await create(body);
      expect([res.status, body]).toEqual([400, body]);
    }
    expect((await create(rent({ start_date: '2025-12-07' }))).status).toBe(201);
    expect((await create(rent({ end_date: '2026-10-31' }))).status).toBe(201);
  });

  it('checks end_date against the stored start on update', async () => {
    const id = (await create(rent())).body.data.id;
    const res = await request(app)
      .put(`${api}/${id}`)
      .send({ end_date: '2026-10-01' });
    expect(res.status).toBe(400);
    expect((await request(app).put(`${api}/${id}`).send({})).status).toBe(400);
    expect(ruleRow(id).end_date).toBeNull();
  });

  it('rejects a category that is not the user’s own', async () => {
    const foreign = await create(rent({ category_id: 'cB' }));
    expect(foreign.status).toBe(400);
    expect(foreign.body.message).toMatch(/does not belong/);
    const id = (await create(rent())).body.data.id;
    const put = await request(app)
      .put(`${api}/${id}`)
      .send({ category_id: 'cB' });
    expect(put.status).toBe(400);
    expect(ruleRow(id).category_id).toBe('c1');
  });

  it('404s for another user’s rule ids', async () => {
    const id = (await create(rent())).body.data.id;
    currentUser = { email: 'b@x.io', spreadsheetId: 'sheetB' };
    expect((await request(app).get(`${api}/${id}`)).status).toBe(404);
    expect(
      (await request(app).put(`${api}/${id}`).send({ amount: 1 })).status
    ).toBe(404);
    expect((await request(app).delete(`${api}/${id}`)).status).toBe(404);
    const res = await run();
    expect(res.body.data.created).toBe(0);
    expect(ruleRow(id)).toMatchObject({ amount: 1200 });
    expect(ruleRow(id)._deleted_at).toBeUndefined();
  });

  it('caps rules per user', async () => {
    for (let i = 0; i < MAX_RULES_PER_USER; i += 1) seedRule({ name: `r${i}` });
    const res = await create(rent());
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/at most 200/);
  });
});

describe('POST /recurring/run', () => {
  it('creates due occurrences once (idempotent)', async () => {
    const id = (await create(rent())).body.data.id;
    const first = await run();
    expect(first.status).toBe(200);
    expect(first.body.data).toMatchObject({
      created: 2,
      skipped_existing: 0,
      rules_processed: 1,
      rules_skipped: [],
      has_more: false,
    });
    expect(first.body.data.transactions).toHaveLength(2);
    expect(txs()).toEqual([
      expect.objectContaining({
        name: 'Rent',
        amount: 1200,
        category_id: 'c1',
        category_name: 'Housing',
        date: '2026-10-31T12:00:00.000Z',
        source: 'recurring',
        source_id: `${id}:2026-10-31`,
      }),
      expect.objectContaining({
        date: '2026-11-30T12:00:00.000Z',
        source_id: `${id}:2026-11-30`,
      }),
    ]);
    const rule = (await request(app).get(`${api}/${id}`)).body.data;
    expect(rule).toMatchObject({
      last_generated_date: '2026-11-30',
      next_date: '2026-12-31',
    });

    const second = await run();
    expect(second.body.data).toMatchObject({ created: 0, skipped_existing: 0 });
    expect(txs()).toHaveLength(2);
  });

  it('includes today and skips occurrences that exist, even deleted ones', async () => {
    const id = (
      await create(rent({ frequency: 'weekly', start_date: '2026-11-24' }))
    ).body.data.id;
    expect((await run()).body.data.created).toBe(3); // 11-24, 12-01, 12-08
    const deleted = txs()[0];
    expect(
      (await request(app).delete(`/api/v1/transactions/${deleted._id}`)).status
    ).toBe(200);

    // Lose the progress marker: every occurrence is found again and skipped.
    ruleRow(id).last_generated_date = null;
    const again = await run();
    expect(again.body.data).toMatchObject({ created: 0, skipped_existing: 3 });
    expect(txs()).toHaveLength(2);
    expect(ruleRow(id).last_generated_date).toBe('2026-12-08');
  });

  it('leaves paused rules alone and skips the paused period on resume', async () => {
    const id = (
      await create(
        rent({ frequency: 'weekly', start_date: '2026-11-10', active: false })
      )
    ).body.data.id;
    expect((await request(app).get(`${api}/${id}`)).body.data.next_date).toBe(
      null
    );
    expect((await run()).body.data).toMatchObject({
      created: 0,
      rules_processed: 0,
    });

    const resumed = await request(app)
      .put(`${api}/${id}`)
      .send({ active: true });
    expect(resumed.body.data).toMatchObject({
      active: true,
      last_generated_date: '2026-12-07',
      next_date: '2026-12-08',
    });
    const res = await run();
    expect(res.body.data.created).toBe(1);
    expect(txs()[0].date).toBe('2026-12-08T12:00:00.000Z');

    // Pause/resume again the same day: nothing is lost or repeated.
    await request(app).put(`${api}/${id}`).send({ active: false });
    await request(app).put(`${api}/${id}`).send({ active: true });
    expect(ruleRow(id).last_generated_date).toBe('2026-12-08');
    expect((await run()).body.data.created).toBe(0);
  });

  it('stops at end_date', async () => {
    const id = (
      await create(rent({ start_date: '2026-09-15', end_date: '2026-11-15' }))
    ).body.data.id;
    expect((await run()).body.data.created).toBe(3);
    const rule = (await request(app).get(`${api}/${id}`)).body.data;
    expect(rule).toMatchObject({
      last_generated_date: '2026-11-15',
      next_date: null,
    });
  });

  it('does not generate future occurrences', async () => {
    await create(rent({ start_date: '2026-12-09' }));
    expect((await run()).body.data.created).toBe(0);
  });

  it('applies edits to future occurrences only; delete keeps transactions', async () => {
    const id = (
      await create(rent({ frequency: 'weekly', start_date: '2026-11-24' }))
    ).body.data.id;
    await run();
    await request(app)
      .put(`${api}/${id}`)
      .send({ amount: 99, name: 'New rent', category_id: 'c2' });
    expect(txs().map((t) => [t.name, t.amount, t.category_name])).toEqual([
      ['Rent', 1200, 'Housing'],
      ['Rent', 1200, 'Housing'],
      ['Rent', 1200, 'Housing'],
    ]);

    jest.setSystemTime(new Date('2026-12-15T09:00:00.000Z'));
    try {
      await run();
    } finally {
      jest.setSystemTime(NOW);
    }
    expect(txs()[3]).toMatchObject({
      name: 'New rent',
      amount: 99,
      category_id: 'c2',
      category_name: 'Subscriptions',
      date: '2026-12-15T12:00:00.000Z',
    });

    await request(app).delete(`${api}/${id}`);
    expect(txs()).toHaveLength(4);
    expect((await run()).body.data).toMatchObject({
      created: 0,
      rules_processed: 0,
    });
  });

  it('uses the category’s current name and skips rules whose category is gone', async () => {
    await create(rent());
    sheets.sheetA.categories[0].name = 'Home';
    const gone = (await create(rent({ name: 'Gym', category_id: 'c2' }))).body
      .data.id;
    sheets.sheetA.categories.splice(1, 1);
    const bad = seedRule({ amount: 'abc' });
    const badDate = seedRule({ start_date: '2026-02-30' });

    const res = await run();
    expect(res.body.data).toMatchObject({
      created: 2,
      rules_processed: 1,
      rules_skipped: expect.arrayContaining([
        { id: gone, reason: 'missing_category' },
        { id: bad._id, reason: 'invalid_rule' },
        { id: badDate._id, reason: 'invalid_rule' },
      ]),
    });
    expect(txs().every((t) => t.category_name === 'Home')).toBe(true);
    expect(ruleRow(gone).last_generated_date).toBeNull();
  });

  it('checks goal alerts once per run, never for a future time', async () => {
    await create(rent({ frequency: 'weekly', start_date: '2026-11-24' }));
    await create(rent({ name: 'Gym', start_date: '2026-11-30' }));
    await run();
    expect(scheduleGoalAlerts).toHaveBeenCalledTimes(1);
    // Today's occurrence is dated noon, after NOW: capped at now.
    expect(scheduleGoalAlerts.mock.calls[0][1]).toBe(NOW.toISOString());

    // A backfill of past days only checks with its latest (past) date.
    scheduleGoalAlerts.mockClear();
    seedRule({
      frequency: 'monthly',
      start_date: '2026-10-01',
      end_date: '2026-11-01',
    });
    await run();
    expect(scheduleGoalAlerts.mock.calls).toEqual([
      [expect.anything(), '2026-11-01T12:00:00.000Z'],
    ]);
  });

  it('caps occurrences per rule and per run; the next run picks up the rest', async () => {
    // Weekly since 2016: ~570 occurrences each (seeded: requests can't start that far back).
    const a = seedRule({ start_date: '2016-01-05' });
    const b = seedRule({ start_date: '2016-01-05' });
    const first = await run();
    expect(first.body.data).toMatchObject({
      created: MAX_OCCURRENCES_PER_RUN,
      has_more: true,
    });
    const ofRule = (id: string) =>
      txs().filter((t) => t.source_id.startsWith(`${id}:`));
    expect(ofRule(a._id)).toHaveLength(MAX_OCCURRENCES_PER_RULE);
    expect(ofRule(b._id)).toHaveLength(
      MAX_OCCURRENCES_PER_RUN - MAX_OCCURRENCES_PER_RULE
    );
    expect(ruleRow(a._id).last_generated_date).toBe(
      ofRule(a._id)[MAX_OCCURRENCES_PER_RULE - 1].source_id.split(':')[1]
    );
    expect(createManyCalls).toBe(10);

    let res = first;
    for (let i = 0; i < 5 && res.body.data.has_more; i += 1) res = await run();
    expect(res.body.data.has_more).toBe(false);
    const total = (start: string) =>
      Math.floor((NOW.getTime() - Date.parse(`${start}T00:00:00Z`)) / 6048e5) +
      1;
    expect(ofRule(a._id)).toHaveLength(total('2016-01-05'));
    expect(ofRule(b._id)).toHaveLength(total('2016-01-05'));
    const ids = txs().map((t) => t.source_id);
    expect(new Set(ids).size).toBe(ids.length);
    expect((await run()).body.data).toMatchObject({
      created: 0,
      has_more: false,
    });
  });

  it('keeps progress at the last written occurrence when a chunk fails, and a retry finishes', async () => {
    // 53 weekly occurrences (2025-12-09 .. 2026-12-08): chunks of 50 + 3.
    const id = (
      await create(rent({ frequency: 'weekly', start_date: '2025-12-09' }))
    ).body.data.id;
    fail.createManyCall = 2;
    const failed = await run();
    expect(failed.status).toBe(500);
    expect(failed.body.data).toEqual({ created: 50, not_written: 3 });
    expect(txs()).toHaveLength(50);
    expect(ruleRow(id).last_generated_date).toBe(
      txs()[49].source_id.split(':')[1]
    );
    // Logs carry only message/code/status, never the request config.
    expect(JSON.stringify(logged)).not.toMatch(/secret|Bearer/);

    fail.createManyCall = null;
    const retry = await run();
    expect(retry.body.data).toMatchObject({ created: 3, skipped_existing: 0 });
    expect(txs()).toHaveLength(53);
    expect(ruleRow(id).last_generated_date).toBe('2026-12-08');
  });

  it('does not duplicate when advancing the rule fails', async () => {
    const id = (
      await create(rent({ frequency: 'weekly', start_date: '2026-11-24' }))
    ).body.data.id;
    fail.ruleUpdate = true;
    const res = await run();
    expect(res.status).toBe(200);
    expect(res.body.data.created).toBe(3);
    expect(ruleRow(id).last_generated_date).toBeNull();

    fail.ruleUpdate = false;
    const retry = await run();
    expect(retry.body.data).toMatchObject({ created: 0, skipped_existing: 3 });
    expect(txs()).toHaveLength(3);
    expect(ruleRow(id).last_generated_date).toBe('2026-12-08');
  });

  it('refuses a concurrent run for the same sheet with 409', async () => {
    await create(rent({ frequency: 'weekly', start_date: '2026-11-24' }));
    readDelayMs = 50;
    const [one, two] = await Promise.all([run(), run()]);
    expect([one.status, two.status].sort()).toEqual([200, 409]);
    const refused = one.status === 409 ? one : two;
    expect(refused.body.message).toMatch(/busy/);
    expect(txs()).toHaveLength(3);

    // Released afterwards, and other sheets were never blocked.
    readDelayMs = 0;
    expect((await run()).status).toBe(200);
  });

  it('does not block another user’s run', async () => {
    readDelayMs = 50;
    // supertest only sends once .then is called; let mine pass auth first.
    const mine = run().then((r) => r);
    await new Promise((r) => setTimeout(r, 10));
    currentUser = { email: 'b@x.io', spreadsheetId: 'sheetB' };
    const theirs = run().then((r) => r);
    expect((await mine).status).toBe(200);
    expect((await theirs).status).toBe(200);
  });

  it('500s without writing when a read fails', async () => {
    await create(rent());
    readDelayMs = 0;
    const spy = jest
      .spyOn(Promise, 'all')
      .mockRejectedValueOnce(new Error('read failed'));
    const res = await run();
    spy.mockRestore();
    expect(res.status).toBe(500);
    expect(res.body.message).toBe('Failed to run recurring transactions');
    expect(txs()).toHaveLength(0);
    expect((await run()).status).toBe(200);
  });

  it('refuses rule edits and deletes while a run is going', async () => {
    const id = (
      await create(rent({ frequency: 'weekly', start_date: '2026-11-24' }))
    ).body.data.id;
    readDelayMs = 50;
    // supertest only sends once .then is called.
    const running = run().then((r) => r);
    await new Promise((r) => setTimeout(r, 10));
    const put = await request(app).put(`${api}/${id}`).send({ active: false });
    const del = await request(app).delete(`${api}/${id}`);
    expect([put.status, del.status]).toEqual([409, 409]);
    expect(put.body.message).toMatch(/busy/);
    expect((await running).status).toBe(200);
    readDelayMs = 0;
    expect(
      (await request(app).put(`${api}/${id}`).send({ active: false })).status
    ).toBe(200);
  });

  it('refuses a run while a rule edit holds the sheet, then lets it through', async () => {
    const id = (
      await create(rent({ frequency: 'weekly', start_date: '2026-11-24' }))
    ).body.data.id;
    readDelayMs = 100;
    const editing = request(app)
      .put(`${api}/${id}`)
      .send({ amount: 5 })
      .then((r) => r);
    await new Promise((r) => setTimeout(r, 20));
    const refused = await run();
    expect(refused.status).toBe(409);
    expect((await editing).status).toBe(200);
    readDelayMs = 0;
    expect((await run()).body.data.created).toBe(3);
  });

  it('stops advancing rules after the first failed update', async () => {
    await create(rent({ frequency: 'weekly', start_date: '2026-11-24' }));
    await create(rent({ name: 'Gym', start_date: '2026-11-30' }));
    fail.ruleUpdate = true;
    const { getUserTable } = jest.requireMock(
      '../src/services/sheetDb/userContext'
    );
    const before = getUserTable.mock.results.length;
    expect((await run()).status).toBe(200);
    const updates = await Promise.all(
      getUserTable.mock.results
        .slice(before)
        .map((r: { value: Promise<Row> }) => r.value)
    );
    const calls = updates.reduce(
      (n: number, t: Row) => n + t.update.mock.calls.length,
      0
    );
    expect(calls).toBe(1);
  });

  it('never backfills before last_generated_date when the schedule changes', async () => {
    const id = (
      await create(rent({ frequency: 'weekly', start_date: '2026-11-24' }))
    ).body.data.id;
    await run(); // 11-24, 12-01, 12-08
    const changed = await request(app)
      .put(`${api}/${id}`)
      .send({ frequency: 'monthly', start_date: '2026-10-05' });
    expect(changed.body.data.next_date).toBe('2027-01-05');
    expect((await run()).body.data.created).toBe(0);
    expect(txs()).toHaveLength(3);
  });

  it('resuming after weeks paused skips the paused weeks only', async () => {
    const id = (
      await create(rent({ frequency: 'weekly', start_date: '2026-11-03' }))
    ).body.data.id;
    jest.setSystemTime(new Date('2026-11-10T13:00:00.000Z'));
    try {
      expect((await run()).body.data.created).toBe(2); // 11-03, 11-10
      await request(app).put(`${api}/${id}`).send({ active: false });
    } finally {
      jest.setSystemTime(NOW);
    }
    expect((await run()).body.data.created).toBe(0);
    await request(app).put(`${api}/${id}`).send({ active: true });
    expect((await run()).body.data.created).toBe(1);
    expect(txs().map((t) => t.date.slice(0, 10))).toEqual([
      '2026-11-03',
      '2026-11-10',
      '2026-12-08',
    ]);
  });

  it('limits successful runs per user', async () => {
    for (let i = 0; i < 10; i += 1) expect((await run()).status).toBe(200);
    expect((await run()).status).toBe(429);
  });
});
