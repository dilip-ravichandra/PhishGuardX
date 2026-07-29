import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../features/auth/api';
import { Card } from '../../components/ui/Card';

/**
 * This is still the Milestone 1 authentication/RBAC verification view -
 * only the visual shell changed (moved from a standalone page into the
 * Milestone 2 dashboard layout, restyled to the UI Development Standard).
 * The underlying logic (AuthContext, admin-only query) is untouched.
 */
export function ProfilePage() {
  const { user } = useAuth();

  const adminCountQuery = useQuery({
    queryKey: ['admin-user-count'],
    queryFn: authApi.adminUserCount,
    retry: false
  });

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-slate-100">Profile</h1>

      <Card className="max-w-md">
        <h2 className="mb-1 text-lg font-semibold text-slate-100">{user?.name}</h2>
        <p className="mb-4 text-sm text-slate-400">{user?.email}</p>
        <p className="mb-4 text-xs uppercase tracking-wide text-slate-500">Role: {user?.role}</p>

        <div className="rounded-lg border border-border bg-surface p-3 text-sm">
          <p className="mb-1 font-medium text-slate-300">Admin-only data (RBAC check)</p>
          {adminCountQuery.isLoading && <p className="text-slate-500">Checking access...</p>}
          {adminCountQuery.isSuccess && (
            <p className="text-brand">Access granted - total users: {adminCountQuery.data}</p>
          )}
          {adminCountQuery.isError && <p className="text-red-400">Access denied (admin role required)</p>}
        </div>
      </Card>
    </div>
  );
}
