import useSWR from 'swr';
import {
  AdminService,
  type AdminOverview,
  type AdminSystemStatus,
} from '@/lib/admin-service';

/**
 * Admin dashboard data. Pass `enabled: false` until the user is known to be
 * an admin so non-admins never fire the (403-ing) requests.
 */
export function useAdminOverview(enabled: boolean) {
  const { data, error, mutate, isValidating } = useSWR<AdminOverview>(
    enabled ? 'admin-overview' : null,
    () => AdminService.getOverview(),
    { revalidateOnFocus: false }
  );
  return {
    overview: data,
    loading: enabled && data === undefined && !error,
    refreshing: isValidating,
    error:
      error instanceof Error ? error.message : error ? String(error) : null,
    refresh: () => mutate(),
  };
}

export function useAdminSystem(enabled: boolean) {
  const { data, error, mutate, isValidating } = useSWR<AdminSystemStatus>(
    enabled ? 'admin-system' : null,
    () => AdminService.getSystem(),
    { revalidateOnFocus: false }
  );
  return {
    system: data,
    loading: enabled && data === undefined && !error,
    refreshing: isValidating,
    error:
      error instanceof Error ? error.message : error ? String(error) : null,
    refresh: () => mutate(),
  };
}
