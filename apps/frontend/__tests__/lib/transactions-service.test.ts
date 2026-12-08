import { TransactionsService } from '../../lib/transactions-service';
import httpClient from '../../lib/http-client';

jest.mock('../../lib/http-client');
jest.mock('../../lib/api-config', () => ({
  API_ENDPOINTS: { TRANSACTIONS: { LIST: '/transactions' } },
}));
const mockedGet = httpClient.get as jest.Mock;

const rows = (page: number, count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: `p${page}-${i}` }));

/** A backend with `total` rows served `perPage` at a time. */
function serve(total: number, perPage: number) {
  mockedGet.mockImplementation(async (url: string) => {
    const page = Number(
      new URLSearchParams(url.split('?')[1]).get('page') ?? 1
    );
    const totalPages = Math.ceil(total / perPage);
    const count = Math.max(0, Math.min(perPage, total - (page - 1) * perPage));
    return {
      data: {
        success: true,
        data: rows(page, count),
        pagination: {
          page,
          per_page: perPage,
          total,
          total_pages: totalPages,
          has_next: page < totalPages,
          has_prev: page > 1,
        },
      },
    };
  });
}

const range = {
  date_from: '2026-07-01T00:00:00.000Z',
  date_to: '2026-12-31T23:59:59.999Z',
  per_page: 500,
};

beforeEach(() => mockedGet.mockReset());

describe('TransactionsService.getAllTransactions', () => {
  it('reads every page past the first 500 rows', async () => {
    serve(1234, 500);
    const result = await TransactionsService.getAllTransactions(range, 10);
    expect(result.complete).toBe(true);
    expect(result.transactions).toHaveLength(1234);
    expect(mockedGet).toHaveBeenCalledTimes(3);
    const query = new URLSearchParams(mockedGet.mock.calls[2][0].split('?')[1]);
    expect(query.get('page')).toBe('3');
    expect(query.get('per_page')).toBe('500');
    expect(query.get('date_from')).toBe(range.date_from);
    expect(query.get('date_to')).toBe(range.date_to);
  });

  it('stops at the page limit and reports the result as incomplete', async () => {
    serve(1234, 500);
    const result = await TransactionsService.getAllTransactions(range, 2);
    expect(result.complete).toBe(false);
    expect(result.transactions).toHaveLength(1000);
    expect(mockedGet).toHaveBeenCalledTimes(2);
  });

  it('is complete after one page when there is no next page', async () => {
    serve(3, 500);
    const result = await TransactionsService.getAllTransactions(range, 10);
    expect(result).toEqual({ transactions: rows(1, 3), complete: true });
  });

  it('keeps getTransactions returning just the rows', async () => {
    serve(3, 500);
    await expect(TransactionsService.getTransactions(range)).resolves.toEqual(
      rows(1, 3)
    );
  });
});
