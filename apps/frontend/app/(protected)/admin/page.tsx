'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  KeyRound,
  RotateCw,
  Send,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useProtectedRoute } from '@/hooks/useProtectedRoute';
import { useAdminOverview, useAdminSystem } from '@/hooks/useAdmin';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { DashboardStatCard } from '@/components/common/DashboardStatCard';
import { QueryError } from '@/components/common/QueryError';
import { AdminBreakdown } from '@/components/admin/AdminBreakdown';
import { AdminSignupsChart } from '@/components/admin/AdminSignupsChart';
import { AdminSystemCard } from '@/components/admin/AdminSystemCard';
import { percent, signupTrend } from '@/lib/admin-format';
import type { AdminOverview } from '@/lib/admin-service';

function SectionCard({
  title,
  icon: Icon,
  description,
  children,
  className,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={`border border-border ${className ?? ''}`}>
      <CardHeader className="pb-0">
        <CardTitle className="flex items-center gap-2 text-base md:text-lg font-semibold text-foreground">
          <Icon className="h-4 w-4 text-muted-foreground" />
          {title}
        </CardTitle>
        {description && (
          <p className="text-sm text-muted-foreground">{description}</p>
        )}
      </CardHeader>
      <CardContent className="pt-0">{children}</CardContent>
    </Card>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-4 md:space-y-6" aria-busy="true">
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-3">
        <Skeleton className="h-80 rounded-xl lg:col-span-2" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}

function OverviewSections({ overview }: { overview: AdminOverview }) {
  const { totals, activity, authMethods, telegram, emailVerification } =
    overview;
  const trend = signupTrend(totals.newUsers30d, totals.newUsersPrev30d);
  const passwordAccounts =
    emailVerification.verified + emailVerification.unverified;

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <DashboardStatCard
          title="Total users"
          value={totals.totalUsers}
          icon={Users}
          trend={`Not counting ${totals.admins} admin${totals.admins === 1 ? '' : 's'}`}
        />
        <DashboardStatCard
          title="Active (30 days)"
          value={totals.activeUsers30d}
          icon={UserCheck}
          trend={`${percent(totals.activeUsers30d, totals.totalUsers)}% of users`}
        />
        <DashboardStatCard
          title="Active (7 days)"
          value={totals.activeUsers7d}
          icon={Activity}
          trend={`${percent(totals.activeUsers7d, totals.totalUsers)}% of users`}
        />
        <DashboardStatCard
          title="New (30 days)"
          value={totals.newUsers30d}
          icon={UserPlus}
          trend={trend.label}
          trendColor={trend.color}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-3">
        <SectionCard
          title="Signups by month"
          icon={UserPlus}
          className="lg:col-span-2"
        >
          <AdminSignupsChart data={overview.signupsByMonth} />
        </SectionCard>

        <SectionCard
          title="Last sign-in"
          icon={Activity}
          description="When each user last signed in."
        >
          <AdminBreakdown
            total={totals.totalUsers}
            rows={[
              { label: 'Today', value: activity.today },
              {
                label: 'This week',
                value: activity.thisWeek,
                hint: '1–7 days',
              },
              {
                label: 'This month',
                value: activity.thisMonth,
                hint: '7–30 days',
              },
              { label: '1–3 months ago', value: activity.lastQuarter },
              { label: 'Dormant', value: activity.dormant, hint: '90+ days' },
              { label: 'Never signed in', value: activity.never },
            ]}
          />
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 gap-4 md:gap-6 md:grid-cols-3">
        <SectionCard title="Sign-in methods" icon={KeyRound}>
          <AdminBreakdown
            total={totals.totalUsers}
            rows={[
              { label: 'Google only', value: authMethods.google },
              { label: 'Password only', value: authMethods.password },
              { label: 'Both', value: authMethods.both },
            ]}
          />
        </SectionCard>

        <SectionCard title="Telegram" icon={Send}>
          <AdminBreakdown
            total={totals.totalUsers}
            rows={[
              { label: 'Linked', value: telegram.linked },
              { label: 'Not linked', value: telegram.notLinked },
            ]}
          />
        </SectionCard>

        <SectionCard
          title="Email verification"
          icon={ShieldCheck}
          description="Password accounts only."
        >
          {passwordAccounts === 0 ? (
            <p className="text-sm text-muted-foreground">
              No password accounts yet.
            </p>
          ) : (
            <AdminBreakdown
              rows={[
                { label: 'Verified', value: emailVerification.verified },
                { label: 'Unverified', value: emailVerification.unverified },
              ]}
            />
          )}
        </SectionCard>
      </div>
    </div>
  );
}

export default function AdminPage() {
  const { user } = useAuth();
  const { isLoading: isAuthLoading } = useProtectedRoute();
  const router = useRouter();
  const isAdmin = !isAuthLoading && user?.role === 'admin';

  const overview = useAdminOverview(isAdmin);
  const system = useAdminSystem(isAdmin);

  // Server-side enforcement is the real guard (requireAdmin on
  // /api/v1/admin/*) — this is just UX so a non-admin doesn't sit on a
  // blank/erroring page.
  useEffect(() => {
    if (!isAuthLoading && user && user.role !== 'admin') {
      router.replace('/dashboard');
    }
  }, [isAuthLoading, user, router]);

  if (!isAdmin) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div>Loading...</div>
      </div>
    );
  }

  const refreshing = overview.refreshing || system.refreshing;
  const updatedAt = overview.overview
    ? new Date(overview.overview.generatedAt).toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="mx-auto w-full max-w-7xl p-4 md:p-6 space-y-4 md:space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg md:text-xl font-semibold text-foreground">
            Admin
          </h1>
          <p className="text-sm text-muted-foreground">
            Aggregate account stats. No user&apos;s budget data is shown here.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {updatedAt && (
            <span className="hidden text-xs text-muted-foreground sm:inline">
              Updated {updatedAt}
            </span>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void overview.refresh();
              void system.refresh();
            }}
            loading={refreshing && !overview.loading}
            aria-label="Refresh admin stats"
          >
            <RotateCw className="h-4 w-4" />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>
      </div>

      {overview.loading ? (
        <OverviewSkeleton />
      ) : overview.overview ? (
        <>
          {overview.error && (
            <p
              role="status"
              className="rounded-md border border-border bg-muted px-3 py-2 text-sm text-muted-foreground"
            >
              Couldn&apos;t refresh. Showing the stats from {updatedAt}.
            </p>
          )}
          <OverviewSections overview={overview.overview} />
        </>
      ) : (
        <QueryError message={overview.error} onRetry={overview.refresh} />
      )}

      <AdminSystemCard
        system={system.system}
        loading={system.loading}
        error={system.error}
        registryReadMs={overview.overview?.registryReadMs}
      />

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
        Only counts reach this page. Names, emails and budget data never leave
        the server.
      </p>
    </div>
  );
}
