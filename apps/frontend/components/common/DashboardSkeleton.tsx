import { Skeleton } from '@/components/ui/skeleton';

/** Placeholder for the dashboard's content (below the page header). */
export function DashboardSkeleton() {
  return (
    <div className="space-y-4 md:space-y-6" aria-busy="true">
      {/* Hero Card */}
      <Skeleton className="h-40 w-full rounded-xl" />

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="col-span-2 h-24 rounded-xl lg:col-span-1" />
      </div>

      {/* Plan vs Actual */}
      <Skeleton className="h-80 w-full rounded-xl md:h-96" />

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </div>
  );
}
