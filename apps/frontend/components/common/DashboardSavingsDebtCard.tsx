'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { AlertCircle, CreditCard, PiggyBank, RotateCw } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { usePendingAction } from '@/hooks/usePendingAction';
import { formatMoney } from '@/lib/money-format';
import { cn } from '@/lib/utils';
import type { MonthSavingsDebt } from '@/hooks/useMonthSavingsDebt';

interface DashboardSavingsDebtCardProps {
  state: MonthSavingsDebt;
}

const GRID = 'grid grid-cols-2 gap-3 md:gap-4';

// A dash on screen, not read out as "em dash".
const NO_VALUE = (
  <>
    <span aria-hidden="true">—</span>
    <span className="sr-only">Not shown</span>
  </>
);

/**
 * The Dashboard row under the stat cards: "Saved this month" and "Debt
 * paid this month", each linking to its page. Loading, errors and empty
 * states stay inside the row, so it never breaks the rest of the Dashboard.
 */
export function DashboardSavingsDebtCard({
  state,
}: DashboardSavingsDebtCardProps) {
  if (state.status === 'loading') {
    return (
      <div
        className={GRID}
        role="status"
        aria-busy="true"
        aria-label="Loading savings and debts"
      >
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
    );
  }

  if (state.status === 'error') {
    return <RowError onRetry={state.retry} />;
  }

  const { potCount, debtCount, saved, debtPaid, activeDebts, owed } = state;

  if (potCount === 0 && debtCount === 0) {
    return (
      <Card className="border border-border py-0 sm:py-0">
        <CardContent className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4">
          <p className="text-sm text-muted-foreground">
            Put money aside or pay down a debt and it shows here.
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium">
            <Link href="/savings" className="text-primary hover:underline">
              Start a savings pot
            </Link>
            <Link href="/debts" className="text-primary hover:underline">
              Track a debt
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  const debtLine =
    activeDebts === 0
      ? 'All paid off'
      : `${activeDebts} ${activeDebts === 1 ? 'debt' : 'debts'}, ${formatMoney(owed)} still owed`;

  return (
    <div className={GRID}>
      {potCount === 0 ? (
        <LinkTile
          href="/savings"
          title="Saved this month"
          icon={PiggyBank}
          value={NO_VALUE}
          sub="Start a savings pot"
          subIsLink
        />
      ) : saved === null ? (
        <LinkTile
          href="/savings"
          title="Saved this month"
          icon={PiggyBank}
          value={NO_VALUE}
          sub="Open Savings"
          subIsLink
        />
      ) : (
        <LinkTile
          href="/savings"
          title="Saved this month"
          icon={PiggyBank}
          value={saved < 0 ? `−${formatMoney(-saved)}` : formatMoney(saved)}
          sub={saved < 0 ? 'Net withdrawal' : 'Deposits minus withdrawals'}
          tone={saved < 0 ? 'red' : saved > 0 ? 'green' : 'gray'}
        />
      )}

      {debtCount === 0 ? (
        <LinkTile
          href="/debts"
          title="Debt paid this month"
          icon={CreditCard}
          value={NO_VALUE}
          sub="Track a debt"
          subIsLink
        />
      ) : (
        <LinkTile
          href="/debts"
          title="Debt paid this month"
          icon={CreditCard}
          value={debtPaid === null ? NO_VALUE : formatMoney(debtPaid)}
          sub={debtPaid === null ? `Open Debts · ${debtLine}` : debtLine}
          subIsLink={debtPaid === null}
        />
      )}
    </div>
  );
}

const TONES = {
  green: 'text-green-600 dark:text-green-500',
  red: 'text-red-600 dark:text-red-500',
  gray: 'text-muted-foreground',
};

function LinkTile({
  href,
  title,
  icon: Icon,
  value,
  sub,
  subIsLink = false,
  tone = 'gray',
}: {
  href: string;
  title: string;
  icon: LucideIcon;
  value: ReactNode;
  sub: string;
  subIsLink?: boolean;
  tone?: keyof typeof TONES;
}) {
  return (
    <Link
      href={href}
      className="group block rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <Card className="h-full border border-border py-0 transition-colors group-hover:bg-accent/40 sm:py-0">
        <CardContent className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs sm:text-sm font-medium text-muted-foreground mb-1">
                {title}
              </p>
              <p className="truncate text-lg sm:text-xl md:text-2xl font-bold text-foreground">
                {value}
              </p>
              <p
                className={cn(
                  'text-xs mt-1',
                  subIsLink ? 'font-medium text-primary' : TONES[tone]
                )}
              >
                {sub}
              </p>
            </div>
            <Icon className="h-4 w-4 shrink-0 text-muted-foreground sm:h-5 sm:w-5" />
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

function RowError({ onRetry }: { onRetry: () => Promise<unknown> }) {
  const [retry, retrying] = usePendingAction(async () => {
    await onRetry();
  });
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 dark:border-red-900 dark:bg-red-950/40"
    >
      <p className="flex items-center gap-2 text-sm text-red-700 dark:text-red-400">
        <AlertCircle className="h-4 w-4 shrink-0" />
        Couldn&apos;t load savings and debts.
      </p>
      <Button variant="outline" size="sm" onClick={retry} loading={retrying}>
        <RotateCw className="h-4 w-4" />
        Retry
      </Button>
    </div>
  );
}
