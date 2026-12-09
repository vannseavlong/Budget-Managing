'use client';

import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Home,
  Calendar,
  Wallet,
  FileText,
  Menu,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { isActivePath, moreNavItemsFor } from './nav-items';

interface AppbarProps {
  className?: string;
}

/** Bottom-bar tabs; their hrefs match `BOTTOM_BAR_HREFS` in nav-items. */
const tabs: { name: string; href: string; icon: LucideIcon }[] = [
  { name: 'Home', href: '/dashboard', icon: Home },
  { name: 'Track', href: '/tracker', icon: Calendar },
  { name: 'Budget', href: '/budget', icon: Wallet },
  { name: 'Summary', href: '/summary', icon: FileText },
];

const tabClass = (isActive: boolean) =>
  cn(
    'flex h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97]',
    isActive
      ? 'bg-accent text-foreground'
      : 'text-muted-foreground hover:bg-accent hover:text-foreground'
  );

const labelClass = (isActive: boolean) =>
  cn(
    'max-w-full truncate text-xs leading-tight',
    isActive ? 'font-bold' : 'font-medium'
  );

/** Phone bottom navigation: four tabs plus "More" for every other page. */
export function Appbar({ className }: AppbarProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const moreItems = moreNavItemsFor(user?.role);
  const moreActive = moreItems.some((item) =>
    isActivePath(pathname, item.href)
  );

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
        {tabs.map((item) => {
          const isActive = isActivePath(pathname, item.href);
          return (
            <Link
              key={item.name}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={tabClass(isActive)}
            >
              <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className={labelClass(isActive)}>{item.name}</span>
            </Link>
          );
        })}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="More pages"
              className={cn(
                tabClass(moreActive),
                'data-[state=open]:bg-accent data-[state=open]:text-foreground'
              )}
            >
              <Menu className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className={labelClass(moreActive)}>More</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="top"
            align="end"
            sideOffset={8}
            className="w-56 max-w-[calc(100vw-1rem)]"
          >
            {moreItems.map((item) => {
              const isActive = isActivePath(pathname, item.href);
              return (
                <DropdownMenuItem key={item.href} asChild>
                  <Link
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'h-11',
                      isActive && 'bg-accent font-semibold'
                    )}
                  >
                    <item.icon />
                    <span>{item.name}</span>
                  </Link>
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>
    </div>
  );
}
