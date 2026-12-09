'use client';

import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Image from 'next/image';
import { AccountMenu } from './AccountMenu';
import { isActivePath, navItemsFor } from './nav-items';

interface SidebarProps {
  className?: string;
}

export function Sidebar({ className }: SidebarProps) {
  const { user } = useAuth();
  const pathname = usePathname();
  const items = navItemsFor(user?.role);

  return (
    <div
      className={cn(
        'flex h-full w-56 lg:w-64 flex-col bg-card border-r',
        className
      )}
    >
      {/* Header / Brand */}
      <div className="flex h-16 items-center px-6">
        <div className="flex items-center space-x-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg overflow-hidden bg-white">
            <Image
              src="/images/MMS-Logo.png"
              alt="MMS Logo"
              width={32}
              height={32}
              className="h-8 w-8 object-contain"
            />
          </div>
          <span className="text-lg font-semibold text-foreground">MMS</span>
        </div>
      </div>

      <Separator />

      {/* Navigation */}
      <nav className="flex-1 space-y-1 px-3 py-4">
        {items.map((item) => {
          const isActive = isActivePath(pathname, item.href);
          return (
            <Link
              key={item.name}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
            >
              <Button
                variant={isActive ? 'default' : 'ghost'}
                className={cn(
                  'w-full justify-start gap-3 h-11',
                  !isActive && 'text-muted-foreground'
                )}
              >
                <item.icon className="h-5 w-5" />
                {item.name}
              </Button>
            </Link>
          );
        })}
      </nav>

      {/* Account: opens the same menu as the phone avatar */}
      <div className="border-t bg-muted/50 p-2">
        <AccountMenu variant="sidebar" />
      </div>
    </div>
  );
}
