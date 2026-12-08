'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePendingAction } from '@/hooks/usePendingAction';
import { showToast } from '@/hooks/useToast';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import {
  disconnectTelegram,
  getConnectLink,
  getTelegramStatus,
  openInNewTab,
  TelegramStatus,
} from '@/lib/telegram-service';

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

  if (isLoading) {
    return (
      <div className="p-4 border rounded-lg">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-medium">Telegram</h3>
            <p className="text-sm text-muted-foreground">
              Loading connection status...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!status && loadFailed) {
    return (
      <div className="p-4 border rounded-lg space-y-3">
        <div>
          <h3 className="font-medium">Telegram</h3>
          <p className="text-sm text-muted-foreground">
            Couldn&apos;t load your Telegram connection.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={refresh}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-4 border rounded-lg space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center overflow-hidden">
            <Image
              src="/icons/Telegram.png"
              alt="Telegram"
              width={32}
              height={32}
              className="object-contain"
            />
          </div>
          <div className="min-w-0">
            <h3 className="font-medium">Telegram</h3>
            <p className="text-sm text-muted-foreground">
              Receive budget notifications and interact with your data via our
              bot.
            </p>
          </div>
        </div>
        <Switch checked={connected} disabled className="shrink-0" />
      </div>

      <Separator />

      {connected && status ? (
        <div className="space-y-3">
          <div className="text-sm">
            <span className="font-medium text-green-600">✅ Connected</span>
            <p className="text-muted-foreground mt-1">
              {status.username ? (
                <>
                  Connected as <strong>@{status.username}</strong>
                </>
              ) : (
                'Your Telegram chat is connected.'
              )}
            </p>
            {status.connectedAt && (
              <p className="text-xs text-muted-foreground mt-1">
                Connected on {status.connectedAt.toLocaleDateString()}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex">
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
              className="text-red-600 hover:text-red-700"
            >
              {disconnecting ? 'Disconnecting…' : 'Disconnect'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="text-sm">
            <span className="font-medium text-muted-foreground">
              ❌ Not Connected
            </span>
            <p className="text-muted-foreground mt-1">
              Connect your Telegram account to receive budget alerts, spending
              summaries, and manage your finances through our bot.
            </p>
          </div>

          <div className="bg-blue-50 dark:bg-blue-950/40 p-3 rounded-lg text-sm">
            <h4 className="font-medium text-blue-900 dark:text-blue-300 mb-1">
              What you'll get:
            </h4>
            <ul className="text-blue-800 dark:text-blue-300/90 space-y-1 text-xs">
              <li>• Daily/weekly budget summaries</li>
              <li>• Overspending alerts</li>
              <li>• Quick expense logging via chat</li>
              <li>• Goal progress notifications</li>
            </ul>
          </div>

          <Button
            onClick={handleConnect}
            loading={connecting}
            className="w-full"
          >
            {connecting
              ? 'Opening Telegram…'
              : waiting
                ? 'Get a new link'
                : 'Connect to Telegram'}
          </Button>

          {waiting && (
            <p className="text-xs text-muted-foreground text-center">
              Press <strong>Start</strong> in the Telegram chat that just
              opened, then come back here. The link works once and expires in 15
              minutes.
            </p>
          )}
        </div>
      )}

      <Separator />

      <div className="text-xs text-muted-foreground">
        <p>
          <strong>Privacy Note:</strong> We only access your chat ID to send you
          notifications. Your personal messages remain private.
        </p>
      </div>
    </div>
  );
}

export default TelegramConnectionCard;
