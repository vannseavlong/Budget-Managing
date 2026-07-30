'use client';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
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
      className={cn(
        'fixed bottom-0 left-0 right-0 z-50 bg-card border-t border-border md:hidden',
        className
      )}
    >
      <nav className="flex items-center justify-around px-2 py-2">
        {navigationItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link key={item.name} href={item.href} className="flex-1">
              <Button
                variant="ghost"
                className={cn(
                  'w-full h-12 flex flex-col items-center justify-center gap-1 px-2 py-1',
                  isActive
                    ? 'text-foreground bg-accent'
                    : 'text-muted-foreground hover:text-foreground hover:bg-accent'
                )}
              >
                <item.icon
                  className={cn(
                    'h-5 w-5',
                    isActive ? 'text-foreground' : 'text-muted-foreground'
                  )}
                />
                <span
                  className={cn(
                    'text-xs',
                    isActive
                      ? 'text-foreground font-bold'
                      : 'text-muted-foreground font-medium'
                  )}
                >
                  {item.name}
                </span>
              </Button>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
