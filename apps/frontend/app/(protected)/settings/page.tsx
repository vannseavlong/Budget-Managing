'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import {
  Database,
  ExternalLink,
  Globe,
  Info,
  Link as LinkIcon,
  Palette,
  Trash2,
  UserRound,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/components/providers/theme-provider';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import TelegramConnectionCard from '@/components/common/TelegramConnectionCard';
import {
  SettingsNav,
  SettingsRow,
  SettingsSection,
  StatusBadge,
  type SettingsNavItem,
} from '@/components/settings/SettingsSection';
import { initialsOf } from '@/components/layout/AccountMenu';
import { THEME_OPTIONS, type ThemeChoice } from '@/lib/theme-options';
import httpClient from '@/lib/http-client';
import { API_ENDPOINTS } from '@/lib/api-config';

interface UserProfile {
  email: string;
  name: string;
  telegram_username?: string;
  chatId?: string;
  spreadsheetId: string;
  emailVerified?: boolean | null;
}

// Shared http client attaches the stored auth_token (and refreshes on 401).
async function loadProfile(): Promise<UserProfile | null> {
  const { data } = await httpClient.get(API_ENDPOINTS.AUTH.ME);
  return data.success ? data.user : null;
}

// Amounts are formatted in US dollars everywhere today (lib/money-format.ts)
// and the UI is English only, so these are shown as the one choice there is.
const CURRENCIES = [{ value: 'USD', label: 'US dollar (USD, $)' }];
const LANGUAGES = [{ value: 'en', label: 'English' }];

const SECTIONS = [
  { id: 'profile', title: 'Profile', icon: UserRound },
  { id: 'connected-apps', title: 'Connected apps', icon: LinkIcon },
  { id: 'appearance', title: 'Appearance', icon: Palette },
  { id: 'region', title: 'Region', icon: Globe },
  { id: 'your-data', title: 'Your data', icon: Database },
  {
    id: 'danger-zone',
    title: 'Danger zone',
    icon: Trash2,
    tone: 'destructive',
  },
  { id: 'about', title: 'About', icon: Info },
] satisfies SettingsNavItem[];

export default function SettingsPage() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [showSuccessMessage, setShowSuccessMessage] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const fetchProfile = async () => {
      try {
        const profile = await loadProfile();
        if (profile && !cancelled) setUserProfile(profile);
      } catch (error) {
        console.error('Failed to fetch profile:', error);
      }
    };

    fetchProfile();

    // Back from the Telegram link flow: say so, then load the new status.
    const urlParams = new URLSearchParams(window.location.search);
    let hide: ReturnType<typeof setTimeout> | undefined;
    if (urlParams.get('telegram_connected') === 'true') {
      window.history.replaceState({}, document.title, window.location.pathname);
      setShowSuccessMessage(true);
      hide = setTimeout(() => setShowSuccessMessage(false), 3000);
    }

    return () => {
      cancelled = true;
      if (hide) clearTimeout(hide);
    };
  }, []);

  const email = userProfile?.email || user?.email || '';
  const isPassword = user?.provider === 'password';
  const sheetUrl = userProfile?.spreadsheetId
    ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
        userProfile.spreadsheetId
      )}`
    : null;

  return (
    <div className="mx-auto w-full max-w-7xl p-4 md:p-6 space-y-4 md:space-y-6">
      <div>
        <h1 className="text-lg md:text-xl font-semibold text-foreground">
          Settings
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage your profile, connected apps and preferences.
        </p>
      </div>

      <div className="lg:grid lg:grid-cols-[13rem_minmax(0,48rem)] lg:gap-8">
        <SettingsNav
          items={SECTIONS}
          className="hidden lg:sticky lg:top-6 lg:block lg:self-start"
        />
        <div className="min-w-0 space-y-4">
          {showSuccessMessage && (
            <div
              role="status"
              className="rounded-lg border border-success/30 bg-success/10 p-4 text-sm"
            >
              <p className="font-medium text-success">Telegram connected</p>
              <p className="text-muted-foreground">
                Your Telegram account is linked to MMS.
              </p>
            </div>
          )}

          <SettingsSection
            id="profile"
            title="Profile"
            icon={UserRound}
            description="Your account and how you sign in."
          >
            <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
              <Avatar className="h-10 w-10">
                <AvatarImage src={user?.picture} alt="" />
                <AvatarFallback className="bg-muted text-foreground">
                  {initialsOf(user?.name)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground">
                  {user?.name || 'Signed in'}
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  {email || 'Loading…'}
                </p>
              </div>
              {user?.role === 'admin' && (
                <span className="ml-auto shrink-0">
                  <StatusBadge tone="muted">Admin</StatusBadge>
                </span>
              )}
            </div>
            <SettingsRow
              inline
              label="Sign-in method"
              leading={
                isPassword ? undefined : (
                  <Image
                    src="/icons/Google.png"
                    alt=""
                    width={20}
                    height={20}
                    className="shrink-0 object-contain"
                  />
                )
              }
              description={
                isPassword
                  ? userProfile?.emailVerified === false
                    ? 'Check your inbox to verify this email address.'
                    : 'Email and password'
                  : 'Google account'
              }
            >
              {isPassword && userProfile?.emailVerified === false ? (
                <StatusBadge tone="warning">Not verified</StatusBadge>
              ) : (
                <StatusBadge tone="success">Active</StatusBadge>
              )}
            </SettingsRow>
          </SettingsSection>

          <SettingsSection
            id="connected-apps"
            title="Connected apps"
            icon={LinkIcon}
            description="Get notifications and log spending outside the app."
          >
            <TelegramConnectionCard />
          </SettingsSection>

          <SettingsSection
            id="appearance"
            title="Appearance"
            icon={Palette}
            description="Also available from the account menu."
          >
            <SettingsRow
              label="Theme"
              description="System follows your device setting."
            >
              <ToggleGroup
                type="single"
                variant="segmented"
                size="sm"
                aria-label="Theme"
                value={theme}
                onValueChange={(next) => {
                  if (next) setTheme(next as ThemeChoice);
                }}
                className="w-full sm:w-auto"
              >
                {THEME_OPTIONS.map(({ value, label, icon: Icon }) => (
                  <ToggleGroupItem
                    key={value}
                    value={value}
                    aria-label={label}
                    className="flex-1 gap-1.5 px-3 sm:flex-none"
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </SettingsRow>
          </SettingsSection>

          <SettingsSection
            id="region"
            title="Region"
            icon={Globe}
            description="More currencies and languages are coming."
          >
            <SettingsRow
              label="Currency"
              htmlFor="settings-currency"
              description="Used for every amount in the app."
            >
              <Select value="USD" disabled>
                <SelectTrigger
                  id="settings-currency"
                  className="w-full sm:w-56"
                  aria-label="Currency"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CURRENCIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </SettingsRow>
            <SettingsRow
              label="Language"
              htmlFor="settings-language"
              description="Language of menus and messages."
            >
              <Select value="en" disabled>
                <SelectTrigger
                  id="settings-language"
                  className="w-full sm:w-56"
                  aria-label="Language"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LANGUAGES.map((l) => (
                    <SelectItem key={l.value} value={l.value}>
                      {l.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </SettingsRow>
          </SettingsSection>

          <SettingsSection
            id="your-data"
            title="Your data"
            icon={Database}
            description="Everything you add is saved in a Google Sheet you own."
          >
            <SettingsRow
              label="Google Sheet"
              description="Open, download or back up your data from Google Sheets."
            >
              {sheetUrl ? (
                <Button
                  variant="outline"
                  size="sm"
                  asChild
                  className="w-full sm:w-auto"
                >
                  <a href={sheetUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    Open sheet
                  </a>
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled
                  className="w-full sm:w-auto"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  Open sheet
                </Button>
              )}
            </SettingsRow>
          </SettingsSection>

          <SettingsSection
            id="danger-zone"
            title="Danger zone"
            icon={Trash2}
            tone="destructive"
            description="Actions here can't be undone."
          >
            <SettingsRow
              label="Clear all data"
              description="Delete all transactions, budgets and goals. Not available yet."
            >
              <Button
                variant="outline"
                size="sm"
                disabled
                className="w-full text-destructive sm:w-auto"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Clear all data
              </Button>
            </SettingsRow>
          </SettingsSection>

          <SettingsSection id="about" title="About" icon={Info}>
            <SettingsRow
              inline
              label="Monthly Money Management"
              description="A simple way to plan and track your spending."
            >
              <span className="text-sm text-muted-foreground">v1.0.0</span>
            </SettingsRow>
          </SettingsSection>
        </div>
      </div>
    </div>
  );
}
