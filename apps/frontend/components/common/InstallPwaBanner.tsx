'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

const DISMISS_KEY = 'pwa-install-dismissed';

// localStorage can throw (private mode, blocked storage) — treat a failure
// as "not dismissed" on read and best-effort on write.
function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeDismissed(): void {
  try {
    localStorage.setItem(DISMISS_KEY, 'true');
  } catch {
    /* ignore */
  }
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallPwaBanner() {
  const [installEvent, setInstallEvent] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  // Survives re-renders and is checked inside the event handler: the
  // browser can fire `beforeinstallprompt` again after the user closed the
  // banner (e.g. on navigation), and a handler that only checked storage at
  // mount time would pop the banner right back up.
  const dismissedRef = useRef(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const isStandalone = window.matchMedia(
      '(display-mode: standalone)'
    ).matches;
    dismissedRef.current = readDismissed();

    if (isStandalone || dismissedRef.current) return;

    const handler = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
      if (!dismissedRef.current) setVisible(true);
    };
    const installed = () => {
      dismissedRef.current = true;
      setVisible(false);
    };

    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', installed);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', installed);
    };
  }, []);

  const dismiss = () => {
    dismissedRef.current = true;
    setVisible(false);
    writeDismissed();
  };

  const install = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const { outcome } = await installEvent.userChoice;
    if (outcome === 'accepted') {
      dismissedRef.current = true;
      setVisible(false);
    } else {
      dismiss();
    }
  };

  if (!visible) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 flex items-center justify-between gap-3 border-t bg-background px-4 py-3 shadow-lg sm:bottom-4 sm:left-1/2 sm:right-auto sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:rounded-lg sm:border">
      <div className="flex items-center gap-3">
        <img src="/icons/icon-192.png" alt="" className="size-9 rounded-md" />
        <div className="text-sm">
          <p className="font-medium">Install Budget Manager</p>
          <p className="text-muted-foreground">
            Add it to your home screen for quick access.
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button size="sm" onClick={install}>
          <Download />
          Install
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          onClick={dismiss}
          aria-label="Dismiss"
        >
          <X />
        </Button>
      </div>
    </div>
  );
}
