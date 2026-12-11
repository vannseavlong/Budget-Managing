import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PeriodProvider } from '@/components/providers/period-provider';
import TrackerPage from '@/app/(protected)/tracker/page';
import { shortDayLabel, timestampForDay, todayDay } from '@/lib/money-format';
import { chooseOption } from '@/test-utils/select';
import { pickDate } from '@/test-utils/date';

const createTransaction = jest.fn();
const createRule = jest.fn();
const runDue = jest.fn();
const toast = jest.fn();

jest.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { name: 'Tester' } }),
}));
jest.mock('@/hooks/useToast', () => ({
  useToast: () => ({ toast }),
  errorMessage: (e: Error, fallback: string) => e?.message || fallback,
}));
jest.mock('@/hooks/useCategories', () => ({
  useCategories: () => ({
    categories: [{ id: 'c1', name: 'Food' }],
    loading: false,
    loadError: null,
    refreshCategories: jest.fn(),
  }),
}));
jest.mock('@/hooks/useTransactions', () => ({
  useTransactions: () => ({
    transactions: [],
    loading: false,
    error: null,
    refetch: jest.fn(),
    createTransaction,
    updateTransaction: jest.fn(),
    deleteTransaction: jest.fn(),
  }),
}));
jest.mock('@/hooks/useRecurring', () => ({
  useRecurringActions: () => ({ createRule, runDue }),
  useRecurring: () => ({
    rules: [],
    loading: true,
    error: null,
    refetch: jest.fn(),
    createRule: jest.fn(),
    updateRule: jest.fn(),
    deleteRule: jest.fn(),
  }),
}));

function renderTracker() {
  render(
    <PeriodProvider>
      <TrackerPage />
    </PeriodProvider>
  );
}

async function fillForm() {
  fireEvent.change(screen.getByLabelText('Item Name'), {
    target: { value: 'Lunch' },
  });
  fireEvent.change(screen.getByLabelText('Amount'), {
    target: { value: '7.5' },
  });
  // Radix dropdowns open from the keyboard in jsdom.
  const trigger = screen.getByRole('button', { name: /Select Category/ });
  fireEvent.keyDown(trigger, { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Food' }));
}

function yesterday(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return todayDay(d);
}

const localDayOf = (iso: string) => todayDay(new Date(iso));

beforeEach(() => jest.clearAllMocks());

describe('timestampForDay', () => {
  const now = new Date(2026, 11, 9, 14, 30, 15);

  it('uses the current moment for today', () => {
    expect(timestampForDay('2026-12-09', now)).toBe(now.toISOString());
  });

  it('puts another day at the current local time of day', () => {
    expect(timestampForDay('2026-12-08', now)).toBe(
      new Date(2026, 11, 8, 14, 30, 15).toISOString()
    );
  });

  it('rejects empty, malformed and rolled-over days', () => {
    expect(timestampForDay('', now)).toBeNull();
    expect(timestampForDay('12/08/2026', now)).toBeNull();
    expect(timestampForDay('2026-02-30', now)).toBeNull();
  });

  it('labels a day briefly', () => {
    expect(shortDayLabel('2026-12-08')).toBe('Dec 8');
  });
});

describe('Tracker Date field', () => {
  it('defaults to today and adds to today without a day note', async () => {
    createTransaction.mockResolvedValue({ id: 't1' });
    renderTracker();
    expect(screen.getByLabelText('Date')).toHaveAttribute(
      'data-value',
      todayDay()
    );
    await fillForm();
    fireEvent.click(screen.getByRole('button', { name: /Add Transaction/ }));

    await waitFor(() => expect(createTransaction).toHaveBeenCalled());
    const sent = createTransaction.mock.calls[0][0];
    expect(localDayOf(sent.date)).toBe(todayDay());
    expect(toast).toHaveBeenCalledWith({
      title: 'Transaction added',
      description: undefined,
    });
  });

  it('logs a forgotten spend on the day it happened', async () => {
    createTransaction.mockResolvedValue({ id: 't1' });
    renderTracker();
    await fillForm();
    const day = yesterday();
    pickDate(screen.getByLabelText('Date'), day);
    fireEvent.click(screen.getByRole('button', { name: /Add Transaction/ }));

    await waitFor(() => expect(createTransaction).toHaveBeenCalled());
    expect(createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Lunch', amount: 7.5 })
    );
    expect(localDayOf(createTransaction.mock.calls[0][0].date)).toBe(day);
    expect(toast).toHaveBeenCalledWith({
      title: 'Transaction added',
      description: `Added to ${shortDayLabel(day)}`,
    });
    // Ready for the next one: back to today.
    expect(screen.getByLabelText('Date')).toHaveAttribute(
      'data-value',
      todayDay()
    );
  });

  it('keeps the date required: the picker has no Clear', async () => {
    renderTracker();
    fireEvent.click(screen.getByLabelText('Date'));
    expect(screen.getByRole('button', { name: 'Today' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
  });

  it('becomes the start date when Repeat is set', async () => {
    renderTracker();
    expect(screen.getByLabelText('Date')).toBeInTheDocument();
    chooseOption(screen.getByLabelText('Repeat'), 'Monthly');
    expect(screen.queryByLabelText('Date')).toBeNull();
    expect(screen.getByLabelText('Starts on')).toHaveAttribute(
      'data-value',
      todayDay()
    );
  });
});
