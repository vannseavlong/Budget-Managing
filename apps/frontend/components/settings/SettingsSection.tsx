import * as React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface SettingsSectionProps {
  /** Anchor id, so the section nav can link to it. */
  id?: string;
  title: string;
  description?: React.ReactNode;
  icon?: LucideIcon;
  /** Use the destructive colour for the heading (danger zone). */
  tone?: 'default' | 'destructive';
  children: React.ReactNode;
  className?: string;
}

/**
 * One Settings group: a card whose header holds the icon, title and
 * description, followed by its rows. Full width of the settings column on
 * every screen size.
 */
export function SettingsSection({
  id,
  title,
  description,
  icon: Icon,
  tone = 'default',
  children,
  className,
}: SettingsSectionProps) {
  const headingId = React.useId();
  const danger = tone === 'destructive';
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn('scroll-mt-20', className)}
    >
      <Card
        className={cn(
          'gap-0 overflow-hidden py-0 sm:gap-0 sm:py-0',
          danger && 'border-destructive/40'
        )}
      >
        <div
          className={cn(
            'flex items-center gap-3 border-b px-4 py-3 sm:px-6',
            danger ? 'bg-destructive/5' : 'bg-muted/40'
          )}
        >
          {Icon && (
            <span
              aria-hidden="true"
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border bg-background',
                danger ? 'text-destructive' : 'text-muted-foreground'
              )}
            >
              <Icon className="h-4 w-4" />
            </span>
          )}
          <div className="min-w-0">
            <h2
              id={headingId}
              className={cn(
                'text-sm font-semibold',
                danger ? 'text-destructive' : 'text-foreground'
              )}
            >
              {title}
            </h2>
            {description && (
              <p className="text-xs text-muted-foreground">{description}</p>
            )}
          </div>
        </div>
        <div className="divide-y">{children}</div>
      </Card>
    </section>
  );
}

export interface SettingsNavItem {
  id: string;
  title: string;
  icon: LucideIcon;
  tone?: 'default' | 'destructive';
}

/** Jump links to each section; shown beside the sections from `lg`. */
export function SettingsNav({
  items,
  className,
}: {
  items: SettingsNavItem[];
  className?: string;
}) {
  const [active, setActive] = React.useState(items[0]?.id);

  // Highlight the section nearest the top of the screen.
  React.useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const top = entries
          .filter((e) => e.isIntersecting)
          .sort(
            (x, y) => x.boundingClientRect.top - y.boundingClientRect.top
          )[0];
        if (top) setActive(top.target.id);
      },
      { rootMargin: '0px 0px -70% 0px' }
    );
    items.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [items]);

  return (
    <nav aria-label="Settings sections" className={className}>
      <ul className="space-y-0.5">
        {items.map(({ id, title, icon: Icon, tone }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              aria-current={active === id ? 'true' : undefined}
              className={cn(
                'flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors hover:bg-muted',
                active === id && 'bg-muted font-medium',
                tone === 'destructive'
                  ? 'text-destructive'
                  : active === id
                    ? 'text-foreground'
                    : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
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
        'flex gap-3 px-4 py-3 sm:px-6',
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
