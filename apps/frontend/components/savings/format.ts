import type { SavingsGoal } from '@/types/savings';
import { formatMoney } from '@/lib/money-format';

// Shared with the Debts page; re-exported so Savings imports stay put.
export {
  formatDay,
  formatMoney,
  parseAmount,
  todayDay,
} from '@/lib/money-format';

export interface SavingsGoalDisplay {
  /** 0–100, safe for a progress ring even when the pot is over target. */
  ring: number;
  /** `45%`, `120%` (the real figure, may pass 100). */
  percent: string;
  /** `$300 to go`, or `$50 over target`, or `Target reached`. */
  remaining: string;
  /** "Save $X/month to reach it" line, or null when the API gives none. */
  monthly: string | null;
  achieved: boolean;
}

/** What a pot card shows, from the API's goal. */
export function savingsGoalDisplay(goal: SavingsGoal): SavingsGoalDisplay {
  const progress = Number.isFinite(goal.progress) ? goal.progress : 0;
  const ring = Math.min(100, Math.max(0, progress));
  const over = goal.balance - goal.target_amount;

  let remaining: string;
  if (goal.remaining > 0) remaining = `${formatMoney(goal.remaining)} to go`;
  else if (over > 0) remaining = `${formatMoney(over)} over target`;
  else remaining = 'Target reached';

  let monthly: string | null = null;
  if (goal.monthly_needed !== null && goal.months_left !== null) {
    monthly =
      goal.months_left <= 0
        ? `Due now: ${formatMoney(goal.monthly_needed)} still to save`
        : `Save ${formatMoney(goal.monthly_needed)}/month to reach it`;
  }

  return {
    ring,
    // Never round up to 100% before the target is really reached.
    percent: `${progress < 100 ? Math.floor(progress) : Math.round(progress)}%`,
    remaining,
    monthly,
    achieved: goal.status === 'achieved',
  };
}
