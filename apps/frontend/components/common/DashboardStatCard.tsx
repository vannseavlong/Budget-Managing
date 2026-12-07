'use client';

import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';

interface DashboardStatCardProps {
  title: string;
  value: string | number;
  icon?: LucideIcon;
  trend?: string;
  trendColor?: 'green' | 'red' | 'blue' | 'gray';
  className?: string;
}

export function DashboardStatCard({
  title,
  value,
  icon: Icon,
  trend,
  trendColor = 'gray',
  className,
}: DashboardStatCardProps) {
  const trendColorClasses = {
    green: 'text-green-600 dark:text-green-500',
    red: 'text-red-600 dark:text-red-500',
    blue: 'text-blue-600 dark:text-blue-500',
    gray: 'text-muted-foreground',
  };

  return (
    <Card className={cn('border border-border py-0 sm:py-0', className)}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs sm:text-sm font-medium text-muted-foreground mb-1">
              {title}
            </p>
            <p className="truncate text-lg sm:text-xl md:text-2xl font-bold text-foreground">
              {value}
            </p>
            {trend && (
              <p className={cn('text-xs mt-1', trendColorClasses[trendColor])}>
                {trend}
              </p>
            )}
          </div>
          {Icon && (
            <div className="shrink-0">
              <Icon className="h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground" />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
