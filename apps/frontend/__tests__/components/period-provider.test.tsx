import { act, render, renderHook, screen } from '@testing-library/react';
import {
  PERIOD_STORAGE_KEY,
  PeriodProvider,
  monthOfPeriod,
  parsePeriod,
  periodForMonth,
  serializePeriod,
} from '@/components/providers/period-provider';
import { usePeriod } from '@/hooks/usePeriod';
import { formatTrigger, presetRange } from '@/lib/date-range';

const NOW = new Date(2026, 11, 8, 10); // Tue 8 Dec 2026

function renderPeriod() {
  return renderHook(() => usePeriod(), { wrapper: PeriodProvider });
}

describe('PeriodProvider', () => {
  beforeAll(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
  });
  afterAll(() => jest.useRealTimers());
  beforeEach(() => window.sessionStorage.clear());

  it('defaults to this month in a new session', () => {
    const { result } = renderPeriod();
    expect(result.current.period).toEqual(presetRange('this-month'));
    expect(formatTrigger(result.current.period)).toBe(
      '01 Dec, 2026 - 31 Dec, 2026'
    );
  });

  it('shares one period between every consumer', () => {
    function Show({ label }: { label: string }) {
      const { period } = usePeriod();
      return <p>{`${label}: ${formatTrigger(period)}`}</p>;
    }
    let setter: ReturnType<typeof usePeriod>['setPeriod'] = () => {};
    function Grab() {
      setter = usePeriod().setPeriod;
      return null;
    }
    render(
      <PeriodProvider>
        <Show label="a" />
        <Show label="b" />
        <Grab />
      </PeriodProvider>
    );
    act(() => setter(presetRange('all')));
    expect(screen.getByText('a: All time')).toBeInTheDocument();
    expect(screen.getByText('b: All time')).toBeInTheDocument();
  });

  it('keeps the period across a reload in the same session', () => {
    const first = renderPeriod();
    const custom = {
      preset: 'custom' as const,
      from: new Date(2026, 9, 3),
      to: new Date(2026, 10, 14),
    };
    act(() => first.result.current.setPeriod(custom));
    expect(window.sessionStorage.getItem(PERIOD_STORAGE_KEY)).toBe(
      '{"preset":"custom","from":"2026-10-03","to":"2026-11-14"}'
    );
    first.unmount();

    const second = renderPeriod();
    expect(second.result.current.period).toEqual(custom);
  });

  it('restores All time', () => {
    window.sessionStorage.setItem(PERIOD_STORAGE_KEY, '{"preset":"all"}');
    expect(renderPeriod().result.current.period).toEqual(presetRange('all'));
  });

  it('falls back to this month when storage holds junk', () => {
    for (const junk of [
      'not json',
      '{"preset":"yearly"}',
      '{"preset":"custom","from":"2026-12-09","to":"2026-12-01"}',
      '{"preset":"custom","from":"bad"}',
      // 31 February would roll over to 3 March
      '{"preset":"custom","from":"2026-02-31","to":"2026-03-05"}',
    ]) {
      window.sessionStorage.setItem(PERIOD_STORAGE_KEY, junk);
      const { result, unmount } = renderPeriod();
      expect(result.current.period).toEqual(presetRange('this-month'));
      unmount();
    }
  });

  it('usePeriod throws outside the provider', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => usePeriod())).toThrow(/PeriodProvider/);
    (console.error as jest.Mock).mockRestore();
  });
});

describe('parsePeriod / serializePeriod', () => {
  it('recomputes named presets, so This month follows the calendar', () => {
    const stored = serializePeriod(presetRange('this-month', NOW));
    const nextMonth = new Date(2027, 0, 2);
    expect(parsePeriod(stored, nextMonth)).toEqual(
      presetRange('this-month', nextMonth)
    );
    expect(parsePeriod(stored, nextMonth)).toMatchObject({
      from: new Date(2027, 0, 1),
      to: new Date(2027, 0, 31),
    });
  });

  it('round-trips a custom range by local day', () => {
    const range = {
      preset: 'custom' as const,
      from: new Date(2026, 0, 1),
      to: new Date(2026, 11, 31),
    };
    expect(parsePeriod(serializePeriod(range), NOW)).toEqual(range);
  });
});

describe('monthOfPeriod', () => {
  it('is the month itself for a whole month', () => {
    expect(monthOfPeriod(presetRange('last-month', NOW), NOW)).toEqual({
      year: 2026,
      month: 11,
    });
  });

  it('is the month of the end for any other range', () => {
    // Last 7 days from 3 Jan 2027 spans the year boundary.
    const jan3 = new Date(2027, 0, 3);
    expect(monthOfPeriod(presetRange('last-7', jan3), jan3)).toEqual({
      year: 2027,
      month: 1,
    });
    expect(
      monthOfPeriod(
        {
          preset: 'custom',
          from: new Date(2026, 10, 1),
          to: new Date(2026, 10, 29), // one day short of November
        },
        NOW
      )
    ).toEqual({ year: 2026, month: 11 });
  });

  it('is this month for All time', () => {
    expect(monthOfPeriod(presetRange('all'), NOW)).toEqual({
      year: 2026,
      month: 12,
    });
  });
});

describe('periodForMonth', () => {
  it('keeps the This month / Last month presets', () => {
    expect(periodForMonth(2026, 12, NOW)).toEqual(
      presetRange('this-month', NOW)
    );
    const jan = new Date(2027, 0, 15);
    expect(periodForMonth(2026, 12, jan)).toEqual(
      presetRange('last-month', jan)
    );
  });

  it('covers the whole month, leap February included', () => {
    expect(periodForMonth(2028, 2, NOW)).toEqual({
      preset: 'custom',
      from: new Date(2028, 1, 1),
      to: new Date(2028, 1, 29),
    });
    expect(periodForMonth(2026, 2, NOW)).toMatchObject({
      to: new Date(2026, 1, 28),
    });
  });
});
