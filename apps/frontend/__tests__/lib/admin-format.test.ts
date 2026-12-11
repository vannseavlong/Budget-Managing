import {
  formatUptime,
  latencyStatus,
  monthLabel,
  percent,
  signupTrend,
} from '@/lib/admin-format';

describe('admin-format', () => {
  it('percent handles zero totals and rounds', () => {
    expect(percent(1, 0)).toBe(0);
    expect(percent(1, 3)).toBe(33);
    expect(percent(5, 5)).toBe(100);
  });

  it('monthLabel uses UTC month names', () => {
    expect(monthLabel('2026-01')).toBe('Jan');
    expect(monthLabel('2026-12', true)).toBe("Dec '26");
    expect(monthLabel('bad')).toBe('bad');
  });

  it('formatUptime picks the two largest units', () => {
    expect(formatUptime(59)).toBe('59s');
    expect(formatUptime(3720)).toBe('1h 2m');
    expect(formatUptime(93784)).toBe('1d 2h');
    expect(formatUptime(-1)).toBe('—');
  });

  it('signupTrend compares with the previous 30 days', () => {
    expect(signupTrend(3, 1)).toEqual({
      label: '+2 vs previous 30 days',
      color: 'green',
    });
    expect(signupTrend(0, 2).color).toBe('red');
    expect(signupTrend(2, 2).color).toBe('gray');
  });

  it('latencyStatus thresholds', () => {
    expect(latencyStatus(200)).toBe('fast');
    expect(latencyStatus(1200)).toBe('ok');
    expect(latencyStatus(4000)).toBe('slow');
  });
});
