'use client';

import { cn } from '@/lib/utils';
import { Home, Calendar, Wallet, FileText, Settings } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

interface AppbarProps {
  className?: string;
}

const navigationItems = [
  {
    name: 'Home',
    href: '/dashboard',
    icon: Home,
  },
  {
    name: 'Track',
    href: '/tracker',
    icon: Calendar,
  },
  {
    name: 'Budget',
    href: '/budget',
    icon: Wallet,
  },
  {
    name: 'Summary',
    href: '/summary',
    icon: FileText,
  },
  {
    name: 'Settings',
    href: '/settings',
    icon: Settings,
  },
];

export function Appbar({ className }: AppbarProps) {
  const pathname = usePathname();

  return (
    <div
      data-bottom-nav
      className={cn(
        'fixed bottom-0 left-0 right-0 z-50 bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80 border-t border-border pb-[env(safe-area-inset-bottom)] md:hidden',
        className
      )}
    >
      <nav
        aria-label="Primary"
        className="mx-auto flex max-w-lg items-stretch justify-around gap-1 px-2 py-1.5"
      >
        {navigationItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.name}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97]',
                isActive
                  ? 'bg-accent text-foreground'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground'
              )}
            >
              <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span
                className={cn(
                  'max-w-full truncate text-xs leading-tight',
                  isActive ? 'font-bold' : 'font-medium'
                )}
              >
                {item.name}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
