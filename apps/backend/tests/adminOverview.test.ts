jest.mock('../src/services/sheetDb/adapter', () => ({
  getAdapter: jest.fn(),
}));

import { summarizeUsers, SIGNUP_MONTHS } from '../src/services/admin/overview';

const NOW = Date.parse('2026-12-11T12:00:00Z');
const daysAgo = (d: number) => new Date(NOW - d * 86400000).toISOString();

describe('summarizeUsers edge rows', () => {
  const result = summarizeUsers(
    [
      // blank role: not counted, same as /admin/stats
      { role: '', google_sub: 'g', last_login_at: daysAgo(1) },
      // neither sign-in method: left out of the method split
      { role: 'user', last_login_at: daysAgo(-2) },
    ],
    NOW
  );

  it('only counts role user', () => {
    expect(result.totals.totalUsers).toBe(1);
    expect(result.totals.admins).toBe(0);
  });

  it('counts a future sign-in as today', () => {
    expect(result.activity.today).toBe(1);
  });

  it('does not guess a sign-in method', () => {
    expect(result.authMethods).toEqual({ google: 0, password: 0, both: 0 });
  });
});

describe('summarizeUsers', () => {
  const rows = [
    // admin: excluded from user counts
    {
      role: 'admin',
      google_sub: 'g0',
      last_login_at: daysAgo(0),
      _created_at: daysAgo(400),
    },
    // google only, active today, linked to Telegram, created this month
    {
      role: 'user',
      email: 'u1@x.io',
      name: 'Una',
      actor_sheet_id: 'sheet-u1',
      google_sub: 'g1',
      last_login_at: daysAgo(0.5),
      _created_at: daysAgo(3),
      chat_id: '1',
      chat_linked_at: daysAgo(2),
    },
    // password only, verified, active 3 days ago, created 40 days ago
    {
      role: 'user',
      password_hash: 'h',
      email_verified: true,
      last_login_at: daysAgo(3),
      _created_at: daysAgo(40),
    },
    // both methods, unverified (string false), active 20 days ago, legacy chat id without link time
    {
      role: 'user',
      google_sub: 'g3',
      password_hash: 'h',
      email_verified: 'false',
      last_login_at: daysAgo(20),
      _created_at: daysAgo(100),
      chat_id: '9',
    },
    // password, never signed in, 60 days ago
    { role: 'user', password_hash: 'h', _created_at: daysAgo(60) },
    // dormant, created two years ago (outside the 12-month window)
    {
      role: 'user',
      google_sub: 'g5',
      last_login_at: daysAgo(200),
      _created_at: daysAgo(730),
    },
    // 45 days ago, no created timestamp
    { role: 'user', google_sub: 'g6', last_login_at: daysAgo(45) },
  ];

  const result = summarizeUsers(rows, NOW);

  it('counts users and admins separately', () => {
    expect(result.totals.totalUsers).toBe(6);
    expect(result.totals.admins).toBe(1);
  });

  it('buckets last sign-in time', () => {
    expect(result.activity).toEqual({
      today: 1,
      thisWeek: 1,
      thisMonth: 1,
      lastQuarter: 1,
      dormant: 1,
      never: 1,
    });
    expect(result.totals.activeUsers7d).toBe(2);
    expect(result.totals.activeUsers30d).toBe(3);
  });

  it('counts new users in the last and previous 30 days', () => {
    expect(result.totals.newUsers30d).toBe(1);
    expect(result.totals.newUsersPrev30d).toBe(1); // 40 days; 60 is outside
  });

  it('builds 12 months of signups ending this month', () => {
    expect(result.signupsByMonth).toHaveLength(SIGNUP_MONTHS);
    expect(result.signupsByMonth[0].month).toBe('2026-01');
    expect(result.signupsByMonth[11]).toEqual({ month: '2026-12', count: 1 });
    const total = result.signupsByMonth.reduce((s, m) => s + m.count, 0);
    expect(total).toBe(4); // 3, 40, 60, 100 days ago
  });

  it('splits sign-in methods', () => {
    expect(result.authMethods).toEqual({ google: 3, password: 2, both: 1 });
  });

  it('only counts signed Telegram links', () => {
    expect(result.telegram).toEqual({ linked: 1, notLinked: 5 });
  });

  it('counts email verification only for password accounts', () => {
    expect(result.emailVerification).toEqual({ verified: 1, unverified: 2 });
  });

  it('never returns per-user fields', () => {
    const json = JSON.stringify(result);
    for (const field of [
      'g1',
      'u1@x.io',
      'Una',
      'sheet-u1',
      'password_hash',
      'actor_sheet_id',
      'chat_id',
    ]) {
      expect(json).not.toContain(field);
    }
  });
});
