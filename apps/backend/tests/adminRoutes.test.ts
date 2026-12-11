jest.mock('../src/middleware/auth', () => ({
  authenticateToken: (req: any, _res: any, next: () => void) => {
    req.user = { email: 'a@x.io', role: req.headers['x-role'] };
    next();
  },
  requireAdmin: (req: any, res: any, next: () => void) => {
    if (req.user.role !== 'admin') {
      res.status(403).json({ success: false });
      return;
    }
    next();
  },
}));
jest.mock('../src/services/admin/overview', () => ({
  getAdminOverview: jest.fn(async () => ({
    totals: { totalUsers: 2 },
    registryReadMs: 5,
  })),
}));
jest.mock('../src/services/sheetDb/adminStats', () => ({
  getUserStats: jest.fn(),
}));
jest.mock('../src/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import express from 'express';
import request from 'supertest';
import adminRoutes from '../src/routes/admin';

const app = express();
app.use('/api/v1/admin', adminRoutes);

describe('admin routes', () => {
  it.each(['/overview', '/system'])('%s is admin-only', async (path) => {
    const res = await request(app)
      .get(`/api/v1/admin${path}`)
      .set('x-role', 'user');
    expect(res.status).toBe(403);
  });

  it('returns the overview with the registry read time', async () => {
    const res = await request(app)
      .get('/api/v1/admin/overview')
      .set('x-role', 'admin');
    expect(res.status).toBe(200);
    expect(res.body.data.totals.totalUsers).toBe(2);
    expect(typeof res.body.data.registryReadMs).toBe('number');
  });

  it('does not leak internal error text', async () => {
    const { getAdminOverview } = jest.requireMock(
      '../src/services/admin/overview'
    );
    getAdminOverview.mockRejectedValueOnce(new Error('sheet 1AbC not found'));
    const res = await request(app)
      .get('/api/v1/admin/overview')
      .set('x-role', 'admin');
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('1AbC');
  });

  it('reports integrations as booleans only', async () => {
    process.env.TELEGRAM_BOT_TOKEN = 'secret-token-value';
    const res = await request(app)
      .get('/api/v1/admin/system')
      .set('x-role', 'admin');
    expect(res.status).toBe(200);
    expect(res.body.data.integrations.telegramBot).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain('secret-token-value');
  });
});
