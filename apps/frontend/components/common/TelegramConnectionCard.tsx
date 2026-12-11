'use client';

import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { usePendingAction } from '@/hooks/usePendingAction';
import { showToast } from '@/hooks/useToast';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/settings/SettingsSection';
import { Check } from 'lucide-react';
import {
  disconnectTelegram,
  getConnectLink,
  getTelegramStatus,
  openInNewTab,
  TelegramStatus,
} from '@/lib/telegram-service';

const PERKS = [
  'Daily and weekly summaries',
  'Overspending alerts',
  'Log expenses from chat',
  'Spend limit alerts',
];

const failed = (title: string) =>
  showToast({
    title,
    description: 'Please try again.',
    variant: 'destructive',
  });

export function TelegramConnectionCard() {
  const [status, setStatus] = useState<TelegramStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const checking = useRef(false);
  // Set after the bot opened: the link is finished in Telegram, so the card
  // checks again when the user comes back to this tab.
  const [waiting, setWaiting] = useState(false);

  const refresh = useCallback(async () => {
    // Coming back to the tab fires both focus and visibilitychange.
    if (checking.current) return;
    checking.current = true;
    try {
      const next = await getTelegramStatus();
      setStatus(next);
      setLoadFailed(false);
      if (next.isConnected) setWaiting(false);
    } catch {
      // Keep what is shown. With nothing shown yet, say so rather than
      // "Not connected": a linked user would otherwise link again.
      setLoadFailed(true);
    } finally {
      checking.current = false;
      setIsLoading(false);
    }
  }, []);

  // `?telegram_connected=true` is read and cleared by the Settings page.
  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!waiting) return;
    const onBack = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    window.addEventListener('focus', onBack);
    document.addEventListener('visibilitychange', onBack);
    return () => {
      window.removeEventListener('focus', onBack);
      document.removeEventListener('visibilitychange', onBack);
    };
  }, [waiting, refresh]);

  const [handleConnect, connecting] = usePendingAction(async () => {
    try {
      await openInNewTab(async () => (await getConnectLink()).url);
      setWaiting(true);
    } catch {
      failed("Couldn't open Telegram");
    }
  });

  const openBot = () => {
    if (status?.botUrl) {
      window.open(status.botUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const [handleDisconnect, disconnecting] = usePendingAction(async () => {
    if (
      !confirm(
        'Are you sure you want to disconnect from Telegram? You will lose access to bot notifications.'
      )
    ) {
      return;
    }
    try {
      await disconnectTelegram();
      setStatus({ isConnected: false });
    } catch {
      failed('Failed to disconnect Telegram');
    }
  });

  const connected = status?.isConnected ?? false;

  const header = (badge: ReactNode) => (
    <div className="flex min-w-0 items-start gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full">
        <Image
          src="/icons/Telegram.png"
          alt=""
          width={32}
          height={32}
          className="object-contain"
        />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h3 className="text-sm font-medium text-foreground">Telegram</h3>
          {badge}
        </div>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Budget alerts, summaries and quick expense logging in chat.
        </p>
      </div>
    </div>
  );

  if (isLoading) {
    return (
      <div className="px-4 py-4 sm:px-6">
        {header(<StatusBadge tone="muted">Checking…</StatusBadge>)}
      </div>
    );
  }

  if (!status && loadFailed) {
    return (
      <div className="space-y-3 px-4 py-4 sm:px-6">
        {header(<StatusBadge tone="warning">Unknown</StatusBadge>)}
        <p className="text-sm text-muted-foreground">
          Couldn&apos;t load your Telegram connection.
        </p>
        <Button variant="outline" size="sm" onClick={refresh}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4 px-4 py-4 sm:px-6">
      {header(
        connected ? (
          <StatusBadge tone="success">Connected</StatusBadge>
        ) : (
          <StatusBadge tone="muted">Not connected</StatusBadge>
        )
      )}

      {connected && status ? (
        <div className="flex flex-col gap-3 rounded-lg bg-muted/50 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 text-sm">
            <p className="text-foreground">
              {status.username ? (
                <>
                  Connected as <strong>@{status.username}</strong>
                </>
              ) : (
                'Your Telegram chat is connected.'
              )}
            </p>
            {status.connectedAt && (
              <p className="mt-0.5 text-xs text-muted-foreground">
                Since {status.connectedAt.toLocaleDateString()}
              </p>
            )}
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex">
            <Button
              variant="outline"
              size="sm"
              onClick={openBot}
              disabled={!status.botUrl}
            >
              Open Bot
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleDisconnect}
              loading={disconnecting}
              className="text-destructive hover:text-destructive"
            >
              {disconnecting ? 'Disconnecting…' : 'Disconnect'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <ul className="grid gap-1.5 rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground sm:grid-cols-2">
            {PERKS.map((perk) => (
              <li key={perk} className="flex items-center gap-2">
                <Check
                  className="h-4 w-4 shrink-0 text-success"
                  aria-hidden="true"
                />
                {perk}
              </li>
            ))}
          </ul>

          <Button
            onClick={handleConnect}
            loading={connecting}
            className="w-full sm:w-auto"
          >
            {connecting
              ? 'Opening Telegram…'
              : waiting
                ? 'Get a new link'
                : 'Connect to Telegram'}
          </Button>

          {waiting && (
            <p className="text-xs text-muted-foreground">
              Press <strong>Start</strong> in the Telegram chat that just
              opened, then come back here. The link works once and expires in 15
              minutes.
            </p>
          )}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        We only use your chat ID to send you notifications. Your personal
        messages stay private.
      </p>
    </div>
  );
}

export default TelegramConnectionCard;
