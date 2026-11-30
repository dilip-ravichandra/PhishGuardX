import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { SyncScreen } from '../components/shared/SyncScreen';
import type { ReactNode } from 'react';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { status } = useAuth();

  if (status === 'loading') {
    return <SyncScreen title="Syncing your session..." subtitle="Reconnecting securely to PhishGuardX." />;
  }

  if (status === 'unauthenticated') {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
