'use client';

import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Wallet, Bell, Search, LogOut, User, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface TopbarProps {
  className?: string;
  title?: string;
}

export function Topbar({ className, title }: TopbarProps) {
  const { user, logout } = useAuth();
  const router = useRouter();

  const handleLogout = async () => {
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
  };

  return (
    <header
      className={cn(
        'sticky top-0 z-40 w-full bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80 border-b border-border pt-[env(safe-area-inset-top)] md:hidden',
        className
      )}
    >
      <div className="flex h-14 items-center justify-between gap-2 px-4">
        {/* Left side - Logo and Title */}
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary">
            <Wallet className="h-5 w-5 text-primary-foreground" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold text-foreground">
              {title || 'Money Manager'}
            </h1>
          </div>
        </div>

        {/* Right side - Actions and Profile */}
        <div className="flex shrink-0 items-center gap-1">
          {/* Search Button */}
          <Button
            variant="ghost"
            size="sm"
            className="h-10 w-10 p-0"
            aria-label="Search"
          >
            <Search className="h-4 w-4 text-muted-foreground" />
          </Button>

          {/* Notifications Button */}
          <Button
            variant="ghost"
            size="sm"
            className="relative h-10 w-10 p-0"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4 text-muted-foreground" />
            {/* Notification dot */}
            <span className="absolute top-2 right-2 h-2 w-2 bg-red-500 rounded-full"></span>
          </Button>

          {/* Profile Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                className="h-10 w-10 p-0 rounded-full"
                aria-label="Account menu"
              >
                <Avatar className="h-8 w-8">
                  <AvatarImage src={user?.picture} alt={user?.name || 'User'} />
                  <AvatarFallback className="bg-muted text-foreground text-xs">
                    {user?.name
                      ? user.name
                          .split(' ')
                          .map((n) => n[0])
                          .join('')
                          .toUpperCase()
                      : 'U'}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-64 max-w-[calc(100vw-1rem)]"
            >
              <div className="flex items-center justify-start gap-2 p-2">
                <div className="flex min-w-0 flex-col space-y-1 leading-none">
                  <p className="font-medium text-sm">
                    {user?.name || 'Demo User'}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {user?.email || 'demo@example.com'}
                  </p>
                </div>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem>
                <User className="mr-2 h-4 w-4" />
                <span>Profile</span>
              </DropdownMenuItem>
              {user?.role === 'admin' && (
                <DropdownMenuItem onClick={() => router.push('/admin')}>
                  <ShieldCheck className="mr-2 h-4 w-4" />
                  <span>Admin</span>
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleLogout} className="text-red-600">
                <LogOut className="mr-2 h-4 w-4" />
                <span>Logout</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
