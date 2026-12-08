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
jest.mock('../src/controllers/savings', () => ({
  getSavingsGoals: handler('getSavingsGoals'),
  getSavingsGoal: handler('getSavingsGoal'),
  createSavingsGoal: handler('createSavingsGoal'),
  updateSavingsGoal: handler('updateSavingsGoal'),
  deleteSavingsGoal: handler('deleteSavingsGoal'),
  getSavingsEntries: handler('getSavingsEntries'),
  createSavingsEntry: handler('createSavingsEntry'),
  updateSavingsEntry: handler('updateSavingsEntry'),
  deleteSavingsEntry: handler('deleteSavingsEntry'),
}));

import express from 'express';
import request from 'supertest';
import savingsRoutes from '../src/routes/savings';

const app = express();
app.use(express.json());
app.use('/api/v1/savings', savingsRoutes);

it.each([
  ['get', '/api/v1/savings', 'getSavingsGoals', {}],
  ['post', '/api/v1/savings', 'createSavingsGoal', {}],
  ['get', '/api/v1/savings/g1', 'getSavingsGoal', { id: 'g1' }],
  ['put', '/api/v1/savings/g1', 'updateSavingsGoal', { id: 'g1' }],
  ['delete', '/api/v1/savings/g1', 'deleteSavingsGoal', { id: 'g1' }],
  ['get', '/api/v1/savings/g1/entries', 'getSavingsEntries', { id: 'g1' }],
  ['post', '/api/v1/savings/g1/entries', 'createSavingsEntry', { id: 'g1' }],
  [
    'put',
    '/api/v1/savings/g1/entries/e1',
    'updateSavingsEntry',
    { id: 'g1', entryId: 'e1' },
  ],
  [
    'delete',
    '/api/v1/savings/g1/entries/e1',
    'deleteSavingsEntry',
    { id: 'g1', entryId: 'e1' },
  ],
] as const)('%s %s → %s', async (method, path, name, params) => {
  const res = await (request(app) as any)[method](path);
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ name, params });
});
