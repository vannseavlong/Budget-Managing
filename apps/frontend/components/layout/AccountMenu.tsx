'use client';

import Link from 'next/link';
import { ChevronsUpDown, LogOut, ShieldCheck, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { usePendingAction } from '@/hooks/usePendingAction';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export function initialsOf(name?: string | null): string {
  if (!name) return 'U';
  const initials = name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
  return initials.slice(0, 2) || 'U';
}

interface AccountMenuProps {
  /**
   * `avatar`: a round avatar button (phone header).
   * `sidebar`: avatar, name and email as one full-width button (desktop
   * sidebar footer); the menu opens above it.
   */
  variant: 'avatar' | 'sidebar';
  className?: string;
}

/** Account menu: who is signed in, Profile, Admin (admins) and Logout. */
export function AccountMenu({ variant, className }: AccountMenuProps) {
  const { user, logout } = useAuth();

  const [handleLogout, loggingOut] = usePendingAction(async () => {
    try {
      await logout();
    } catch (error) {
      console.error('Logout failed:', error);
      // Fall back to a local logout if the server call failed.
      localStorage.clear();
    }
    window.location.href = '/';
  });

  const name = user?.name || 'Signed in';
  const email = user?.email || '';

  const avatar = (size: string) => (
    <Avatar className={size}>
      <AvatarImage src={user?.picture} alt={user?.name || 'User'} />
      <AvatarFallback className="bg-muted text-foreground text-xs">
        {initialsOf(user?.name)}
      </AvatarFallback>
    </Avatar>
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {variant === 'avatar' ? (
          <button
            type="button"
            aria-label="Account menu"
            className={cn(
              'flex h-10 w-10 items-center justify-center rounded-full outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring',
              className
            )}
          >
            {avatar('h-8 w-8')}
          </button>
        ) : (
          <button
            type="button"
            aria-label={`${name}, account menu`}
            className={cn(
              'flex w-full items-center gap-3 rounded-lg p-2 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-accent',
              className
            )}
          >
            {avatar('h-10 w-10')}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-foreground">
                {name}
              </span>
              {email && (
                <span className="block truncate text-xs text-muted-foreground">
                  {email}
                </span>
              )}
            </span>
            <ChevronsUpDown
              className="h-4 w-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          </button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={variant === 'sidebar' ? 'top' : 'bottom'}
        align={variant === 'sidebar' ? 'start' : 'end'}
        className={cn(
          'max-w-[calc(100vw-1rem)]',
          variant === 'sidebar'
            ? 'w-[var(--radix-dropdown-menu-trigger-width)] min-w-56'
            : 'w-64'
        )}
      >
        <div className="flex items-center gap-2 p-2">
          {avatar('h-8 w-8')}
          <div className="flex min-w-0 flex-col gap-1 leading-none">
            <p className="truncate text-sm font-medium">{name}</p>
            {email && (
              <p className="truncate text-xs text-muted-foreground">{email}</p>
            )}
          </div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="cursor-pointer">
          <Link href="/settings">
            <User />
            <span>Profile</span>
          </Link>
        </DropdownMenuItem>
        {user?.role === 'admin' && (
          <DropdownMenuItem asChild className="cursor-pointer">
            <Link href="/admin">
              <ShieldCheck />
              <span>Admin</span>
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={loggingOut}
          onSelect={(event) => {
            // Keep the menu open so "Logging out…" stays visible.
            event.preventDefault();
            void handleLogout();
          }}
          variant="destructive"
        >
          <LogOut />
          <span>{loggingOut ? 'Logging out…' : 'Logout'}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
