'use client';

import { cn } from '@/lib/utils';
import { Wallet } from 'lucide-react';
import { AccountMenu } from '@/components/layout/AccountMenu';

interface TopbarProps {
  className?: string;
  title?: string;
}

/** Phone header: app name and the account menu. Hidden from `md` up. */
export function Topbar({ className, title }: TopbarProps) {
  return (
    <header
      className={cn(
        'sticky top-0 z-40 w-full bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80 border-b border-border pt-[env(safe-area-inset-top)] md:hidden',
        className
      )}
    >
      <div className="flex h-14 items-center justify-between gap-2 px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary">
            <Wallet className="h-5 w-5 text-primary-foreground" />
          </div>
          <h1 className="min-w-0 truncate text-lg font-semibold text-foreground">
            {title || 'Money Manager'}
          </h1>
        </div>

        <AccountMenu variant="avatar" className="shrink-0" />
      </div>
    </header>
  );
}
