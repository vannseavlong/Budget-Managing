import { PlansService } from '../../lib/plans-service';
import httpClient from '../../lib/http-client';
import type { Plan } from '../../types/plans';

jest.mock('../../lib/http-client');
const http = httpClient as jest.Mocked<typeof httpClient>;

const plan: Plan = {
  id: 'p1',
  period: 'week',
  start_date: '2026-12-07',
  amount: 70,
  note: '',
};

beforeEach(() => jest.clearAllMocks());

describe('PlansService', () => {
  it('lists plans for a date range', async () => {
    http.get.mockResolvedValue({ data: { success: true, data: [plan] } });
    await expect(
      PlansService.getPlans('2026-11-30', '2027-01-03')
    ).resolves.toEqual([plan]);
    expect(http.get).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/plans\?from=2026-11-30&to=2027-01-03$/)
    );
  });

  it('upserts with POST', async () => {
    http.post.mockResolvedValue({ data: { success: true, data: plan } });
    const payload = {
      period: 'week' as const,
      start_date: '2026-12-09',
      amount: 70,
    };
    await expect(PlansService.upsertPlan(payload)).resolves.toEqual(plan);
    expect(http.post).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/plans$/),
      payload
    );
  });

  it('deletes by id', async () => {
    http.delete.mockResolvedValue({ data: { success: true } });
    await PlansService.deletePlan('p1');
    expect(http.delete).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/plans\/p1$/)
    );
  });

  it('throws the server message when the API reports failure', async () => {
    http.post.mockResolvedValue({
      data: { success: false, message: 'Validation error' },
    });
    await expect(
      PlansService.upsertPlan({ period: 'day', start_date: 'x', amount: 1 })
    ).rejects.toThrow('Validation error');
  });
});
