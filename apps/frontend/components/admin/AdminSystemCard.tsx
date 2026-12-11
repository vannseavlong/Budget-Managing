'use client';

import { CheckCircle2, CircleDashed, Server } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { formatUptime, latencyStatus } from '@/lib/admin-format';
import type { AdminSystemStatus } from '@/lib/admin-service';
import { cn } from '@/lib/utils';

interface AdminSystemCardProps {
  system?: AdminSystemStatus;
  loading: boolean;
  error: string | null;
  /** Time the overview's Google Sheets registry read took, if loaded. */
  registryReadMs?: number;
}

const INTEGRATIONS: {
  key: keyof AdminSystemStatus['integrations'];
  label: string;
}[] = [
  { key: 'googleSignIn', label: 'Google sign-in' },
  { key: 'emailDelivery', label: 'Email delivery' },
  { key: 'telegramBot', label: 'Telegram bot' },
  { key: 'telegramWebhookSecret', label: 'Telegram webhook secret' },
];

const STATUS_TEXT = {
  fast: 'text-success',
  ok: 'text-warning',
  slow: 'text-destructive',
} as const;

function StatusDot({ tone }: { tone: 'success' | 'warning' | 'destructive' }) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-block h-2 w-2 shrink-0 rounded-full',
        tone === 'success' && 'bg-success',
        tone === 'warning' && 'bg-warning',
        tone === 'destructive' && 'bg-destructive'
      )}
    />
  );
}

function Metric({
  label,
  value,
  className,
}: {
  label: string;
  value: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate text-sm font-semibold text-foreground tabular-nums">
        {value}
      </dd>
    </div>
  );
}

export function AdminSystemCard({
  system,
  loading,
  error,
  registryReadMs,
}: AdminSystemCardProps) {
  // `error` with `system` still set means a refresh failed after an
  // earlier success: show the last status as stale, not as an outage.
  const stale = Boolean(error && system);
  const apiTone: 'success' | 'warning' | 'destructive' =
    error && !system
      ? 'destructive'
      : stale || !system || latencyStatus(system.responseMs) === 'slow'
        ? 'warning'
        : 'success';
  const apiLabel =
    error && !system
      ? 'API not responding'
      : stale
        ? 'Last check failed, showing earlier status'
        : loading
          ? 'Checking API…'
          : 'API online';
  const sheetsStatus =
    registryReadMs === undefined ? undefined : latencyStatus(registryReadMs);

  return (
    <Card className="border border-border">
      <CardHeader className="pb-0">
        <CardTitle className="flex items-center gap-2 text-base md:text-lg font-semibold text-foreground">
          <Server className="h-4 w-4 text-muted-foreground" />
          System status
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 pt-0">
        <div className="flex items-center gap-2 text-sm">
          <StatusDot tone={apiTone} />
          <span className="font-medium text-foreground">{apiLabel}</span>
          {system && !stale && (
            <span className="text-muted-foreground tabular-nums">
              · {system.responseMs} ms
            </span>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-9" />
            ))}
          </div>
        ) : system ? (
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Metric label="Uptime" value={formatUptime(system.uptimeSeconds)} />
            <Metric
              label="Sheets read"
              value={
                sheetsStatus ? (
                  <span className={STATUS_TEXT[sheetsStatus]}>
                    {registryReadMs} ms
                  </span>
                ) : (
                  '—'
                )
              }
            />
            <Metric label="Version" value={`v${system.version}`} />
            <Metric
              label="Environment"
              value={<span className="capitalize">{system.environment}</span>}
            />
          </dl>
        ) : null}

        <Separator />

        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Integrations
          </p>
          {loading ? (
            <div className="space-y-2">
              {INTEGRATIONS.map((i) => (
                <Skeleton key={i.key} className="h-6" />
              ))}
            </div>
          ) : system ? (
            <ul className="divide-y divide-border">
              {INTEGRATIONS.map(({ key, label }) => {
                const on = system.integrations[key];
                return (
                  <li
                    key={key}
                    className="flex items-center justify-between gap-3 py-2 text-sm"
                  >
                    <span className="flex items-center gap-2 text-foreground">
                      {on ? (
                        <CheckCircle2 className="h-4 w-4 text-success" />
                      ) : (
                        <CircleDashed className="h-4 w-4 text-muted-foreground" />
                      )}
                      {label}
                    </span>
                    <Badge variant={on ? 'secondary' : 'outline'}>
                      {on ? 'Configured' : 'Not set'}
                    </Badge>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              Couldn&apos;t reach the server for its status.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
