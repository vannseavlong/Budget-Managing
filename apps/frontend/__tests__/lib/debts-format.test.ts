import {
  debtDisplay,
  formatMonth,
  ordinal,
  parseApr,
  parseBalance,
  parseDueDay,
  payoffLine,
} from '../../components/debts/format';
import type { Debt } from '../../types/debts';

const debt = (over: Partial<Debt>): Debt => ({
  id: 'd1',
  name: 'Card',
  kind: 'credit_card',
  original_amount: 1000,
  opening_balance: 1000,
  apr: null,
  min_payment: null,
  due_day: null,
  status: 'active',
  balance: 1000,
  paid: 0,
  progress: 0,
  payment_count: 0,
  payoff: null,
  payoff_unreachable: false,
  ...over,
});

describe('payoffLine', () => {
  it('shows the payoff month, months and interest when payoff is set', () => {
    expect(
      payoffLine({
        payoff: { months: 14, payoff_month: '2028-02', total_interest: 123.4 },
        payoff_unreachable: false,
      })
    ).toBe('Paid off by Feb 2028 (14 months, $123.40 interest)');
    expect(
      payoffLine({
        payoff: { months: 1, payoff_month: '2026-12', total_interest: 0 },
        payoff_unreachable: false,
      })
    ).toBe('Paid off by Dec 2026 (1 month, $0 interest)');
  });

  it('warns when the minimum payment never gets there', () => {
    expect(payoffLine({ payoff: null, payoff_unreachable: true })).toBe(
      "Minimum payment doesn't cover the interest"
    );
  });

  it('shows nothing without an estimate', () => {
    expect(payoffLine({ payoff: null, payoff_unreachable: false })).toBeNull();
  });
});

describe('debtDisplay', () => {
  it('shows what is left, what is paid down and the due day', () => {
    const view = debtDisplay(
      debt({ balance: 550.5, paid: 449.5, progress: 44.9, due_day: 22 })
    );
    expect(view).toMatchObject({
      ring: 44.9,
      percent: '44%',
      remaining: '$550.50 left',
      paidDown: '$449.50 of $1,000 paid down',
      due: 'Due on the 22nd',
      paidSoFar: '$449.50 paid so far',
      payoff: null,
      paidOff: false,
    });
  });

  it('never shows 100% before it is paid off, and celebrates when it is', () => {
    expect(debtDisplay(debt({ balance: 0.5, progress: 99.9 })).percent).toBe(
      '99%'
    );
    // The server rounds 9,997 of 10,000 paid down to 100.0.
    const almost = debtDisplay(
      debt({ original_amount: 10000, balance: 3, progress: 100 })
    );
    expect(almost.percent).toBe('99%');
    expect(almost.ring).toBeLessThan(100);
    const done = debtDisplay(
      debt({ status: 'paid_off', balance: 0, paid: 1000, progress: 100 })
    );
    expect(done).toMatchObject({
      ring: 100,
      percent: '100%',
      remaining: 'Nothing left to pay',
      paidOff: true,
    });
  });

  it('reads 0 paid down when the balance is above the original', () => {
    const view = debtDisplay(debt({ balance: 1200, progress: 0 }));
    expect(view.paidDown).toBe('$0 of $1,000 paid down');
    expect(view.paidSoFar).toBeNull();
    expect(view.ring).toBe(0);
  });
});

describe('helpers', () => {
  it('formats months and ordinals', () => {
    expect(formatMonth('2027-03')).toBe('Mar 2027');
    expect(
      ['1', '2', '3', '4', '11', '12', '13', '21', '22', '23', '31'].map((n) =>
        ordinal(Number(n))
      )
    ).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '23rd',
      '31st',
    ]);
  });

  it('parses balance, APR and due day inputs', () => {
    expect(parseBalance('0')).toBe(0);
    expect(parseBalance('12.345')).toBe(12.35);
    expect(parseBalance('-1')).toBeNull();
    expect(parseBalance('')).toBeNull();
    expect(parseApr('19.99')).toBe(19.99);
    expect(parseApr('1001')).toBeNull();
    expect(parseDueDay('31')).toBe(31);
    expect(parseDueDay('0')).toBeNull();
    expect(parseDueDay('32')).toBeNull();
    expect(parseDueDay('1.5')).toBeNull();
  });
});
