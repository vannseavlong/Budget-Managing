'use client';

import Link from 'next/link';
import {
  ChevronsUpDown,
  LogOut,
  Monitor,
  Moon,
  Palette,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { usePendingAction } from '@/hooks/usePendingAction';
import { useTheme } from '@/components/providers/theme-provider';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const THEMES = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
] as const;
type ThemeChoice = (typeof THEMES)[number]['value'];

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

/**
 * Account menu: who is signed in, Profile, Admin (admins), Appearance
 * (Light, Dark or System theme) and Logout.
 */
export function AccountMenu({ variant, className }: AccountMenuProps) {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();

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
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Account menu"
            className={cn('rounded-full md:size-10', className)}
          >
            {avatar('h-8 w-8')}
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            aria-label={`${name}, account menu`}
            className={cn(
              'h-auto w-full justify-start gap-3 rounded-lg p-2 has-[>svg]:px-2 text-left font-normal data-[state=open]:bg-accent md:h-auto',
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
          </Button>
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
        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="cursor-pointer">
            <Palette />
            <span>Appearance</span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup
              value={theme}
              onValueChange={(value) => setTheme(value as ThemeChoice)}
            >
              {THEMES.map(({ value, label, icon: Icon }) => (
                <DropdownMenuRadioItem
                  key={value}
                  value={value}
                  className="cursor-pointer"
                >
                  <Icon />
                  <span>{label}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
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
