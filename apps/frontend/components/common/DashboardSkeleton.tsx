import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader } from '@/components/ui/card';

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

      {/* Plan vs Actual: the real card's frame, so nothing jumps */}
      <Card className="border border-border">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-5 w-32 md:h-6" />
            <Skeleton className="h-5 w-24" />
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <Skeleton className="h-64 w-full md:h-80" />
        </CardContent>
      </Card>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </div>
  );
}
