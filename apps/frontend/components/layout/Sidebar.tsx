'use client';

import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { usePendingAction } from '@/hooks/usePendingAction';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  LayoutDashboard,
  Wallet,
  Target,
  Tags,
  Settings,
  LogOut,
  Calendar,
  CalendarRange,
  PieChart,
  ShieldCheck,
  PiggyBank,
  HandCoins,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Image from 'next/image';

interface SidebarProps {
  className?: string;
}

const navigationItems = [
  {
    name: 'Dashboard',
    href: '/dashboard',
    icon: LayoutDashboard,
    current: false,
  },
  {
    name: 'Budget',
    href: '/budget',
    icon: Wallet,
    current: false,
  },
  {
    name: 'Tracker',
    href: '/tracker',
    icon: Calendar,
    current: false,
  },
  {
    name: 'Goals',
    href: '/goals',
    icon: Target,
    current: false,
  },
  {
    name: 'Savings',
    href: '/savings',
    icon: PiggyBank,
    current: false,
  },
  {
    name: 'Debts',
    href: '/debts',
    icon: HandCoins,
    current: false,
  },
  {
    name: 'Planner',
    href: '/planner',
    icon: CalendarRange,
    current: false,
  },
  {
    name: 'Categories',
    href: '/categories',
    icon: Tags,
    current: false,
  },
  {
    name: 'Summary',
    href: '/summary',
    icon: PieChart,
    current: false,
  },
  {
    name: 'Settings',
    href: '/settings',
    icon: Settings,
    current: false,
  },
];

export function Sidebar({ className }: SidebarProps) {
  const { user, logout } = useAuth();
  const pathname = usePathname();

  const items =
    user?.role === 'admin'
      ? [
          ...navigationItems,
          { name: 'Admin', href: '/admin', icon: ShieldCheck, current: false },
        ]
      : navigationItems;

  const [handleLogout, loggingOut] = usePendingAction(async () => {
    try {
      await logout();
      // Force redirect to home page after logout
      window.location.href = '/';
    } catch (error) {
      console.error('Logout failed:', error);
      // Force local logout if there's an error
      localStorage.clear();
      window.location.href = '/';
    }
  });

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
          const isActive = pathname === item.href;
          return (
            <Link key={item.name} href={item.href}>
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

      {/* User Profile Section */}
      <div className="border-t bg-muted/50 p-4">
        <div className="flex items-center space-x-3">
          <Avatar className="h-10 w-10">
            <AvatarImage src={user?.picture} alt={user?.name || 'User'} />
            <AvatarFallback className="bg-muted text-foreground">
              {user?.name
                ? user.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .toUpperCase()
                : 'U'}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-foreground truncate">
              {user?.name || 'Demo User'}
            </p>
            <p className="text-xs text-muted-foreground truncate">
              {user?.email || 'demo@example.com'}
            </p>
          </div>
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={handleLogout}
          loading={loggingOut}
          className="w-full mt-3 justify-start gap-2 text-muted-foreground hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </Button>
      </div>
    </div>
  );
}
