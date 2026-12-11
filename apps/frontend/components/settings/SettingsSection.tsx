import * as React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface SettingsSectionProps {
  title: string;
  description?: React.ReactNode;
  icon?: LucideIcon;
  /** Use the destructive colour for the heading (danger zone). */
  tone?: 'default' | 'destructive';
  children: React.ReactNode;
  className?: string;
}

/**
 * One Settings group: heading and description, then a card of rows.
 * Stacked on phones; from `lg` the heading sits in a left column so every
 * section lines up on the same grid.
 */
export function SettingsSection({
  title,
  description,
  icon: Icon,
  tone = 'default',
  children,
  className,
}: SettingsSectionProps) {
  const id = React.useId();
  return (
    <section
      aria-labelledby={id}
      className={cn(
        'grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-8',
        className
      )}
    >
      <div className="min-w-0 lg:pt-4">
        <h2
          id={id}
          className={cn(
            'flex items-center gap-2 text-base font-semibold',
            tone === 'destructive' ? 'text-destructive' : 'text-foreground'
          )}
        >
          {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
          {title}
        </h2>
        {description && (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      <Card
        className={cn(
          'gap-0 divide-y py-0 sm:gap-0 sm:py-0',
          tone === 'destructive' && 'border-destructive/40'
        )}
      >
        {children}
      </Card>
    </section>
  );
}

interface SettingsRowProps {
  label: React.ReactNode;
  description?: React.ReactNode;
  /** id of the control, so clicking the label focuses it. */
  htmlFor?: string;
  /** Keep the control beside the label on phones (switches, small badges). */
  inline?: boolean;
  /** Shown before the label, e.g. a provider logo. */
  leading?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

/** Label and description on the left, control on the right. */
export function SettingsRow({
  label,
  description,
  htmlFor,
  inline = false,
  leading,
  children,
  className,
}: SettingsRowProps) {
  const Label = htmlFor ? 'label' : 'div';
  return (
    <div
      className={cn(
        'flex gap-3 px-4 py-4 sm:px-6',
        inline
          ? 'items-center justify-between'
          : 'flex-col sm:flex-row sm:items-center sm:justify-between',
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        {leading}
        <div className="min-w-0">
          <Label
            {...(htmlFor ? { htmlFor } : {})}
            className="block text-sm font-medium text-foreground"
          >
            {label}
          </Label>
          {description && (
            <div className="mt-0.5 text-sm text-muted-foreground">
              {description}
            </div>
          )}
        </div>
      </div>
      {children && (
        <div
          className={cn(
            'flex shrink-0 items-center gap-2',
            !inline && 'w-full sm:w-auto'
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}

/** Small status pill used next to a row, e.g. "Connected". */
export function StatusBadge({
  tone,
  children,
}: {
  tone: 'success' | 'muted' | 'warning';
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        tone === 'success' && 'border-success/30 bg-success/10 text-success',
        tone === 'warning' && 'border-warning/30 bg-warning/10 text-warning',
        tone === 'muted' && 'bg-muted text-muted-foreground'
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          tone === 'success' && 'bg-success',
          tone === 'warning' && 'bg-warning',
          tone === 'muted' && 'bg-muted-foreground'
        )}
      />
      {children}
    </span>
  );
}
