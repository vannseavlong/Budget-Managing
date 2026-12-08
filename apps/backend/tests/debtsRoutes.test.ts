jest.mock('longcelot-sheet-db', () => ({
  ValidationError: class ValidationError extends Error {},
}));
jest.mock('../src/middleware/auth', () => ({
  authenticateToken: (req: any, _res: any, next: () => void) => {
    req.user = { email: 'a@x.io', spreadsheetId: 'sheetA' };
    next();
  },
}));
jest.mock('../src/middleware/warmCache', () => ({
  warmCache: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
const handler = (name: string) => (req: any, res: any) =>
  res.status(200).json({ name, params: req.params });
jest.mock('../src/controllers/debts', () => ({
  getDebts: handler('getDebts'),
  getDebt: handler('getDebt'),
  createDebt: handler('createDebt'),
  updateDebt: handler('updateDebt'),
  deleteDebt: handler('deleteDebt'),
  getDebtPayments: handler('getDebtPayments'),
  createDebtPayment: handler('createDebtPayment'),
  updateDebtPayment: handler('updateDebtPayment'),
  deleteDebtPayment: handler('deleteDebtPayment'),
}));

import express from 'express';
import request from 'supertest';
import debtsRoutes from '../src/routes/debts';

const app = express();
app.use(express.json());
app.use('/api/v1/debts', debtsRoutes);

it.each([
  ['get', '/api/v1/debts', 'getDebts', {}],
  ['post', '/api/v1/debts', 'createDebt', {}],
  ['get', '/api/v1/debts/d1', 'getDebt', { id: 'd1' }],
  ['put', '/api/v1/debts/d1', 'updateDebt', { id: 'd1' }],
  ['delete', '/api/v1/debts/d1', 'deleteDebt', { id: 'd1' }],
  ['get', '/api/v1/debts/d1/payments', 'getDebtPayments', { id: 'd1' }],
  ['post', '/api/v1/debts/d1/payments', 'createDebtPayment', { id: 'd1' }],
  [
    'put',
    '/api/v1/debts/d1/payments/p1',
    'updateDebtPayment',
    { id: 'd1', paymentId: 'p1' },
  ],
  [
    'delete',
    '/api/v1/debts/d1/payments/p1',
    'deleteDebtPayment',
    { id: 'd1', paymentId: 'p1' },
  ],
] as const)('%s %s → %s', async (method, path, name, params) => {
  const res = await (request(app) as any)[method](path);
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ name, params });
});
