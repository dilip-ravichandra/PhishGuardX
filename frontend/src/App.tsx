import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { DashboardLayout } from './layouts/DashboardLayout';
import { SystemStatusPage } from './features/system-status/SystemStatusPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { DashboardHomePage } from './pages/dashboard/DashboardHomePage';
import { AnalysisCenterPage } from './pages/dashboard/AnalysisCenterPage';
import { ScanHistoryPage } from './pages/dashboard/ScanHistoryPage';
import { ProfilePage } from './pages/dashboard/ProfilePage';
import { ComingSoonPage } from './pages/dashboard/ComingSoonPage';

const queryClient = new QueryClient();

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <Toaster position="top-right" toastOptions={{ style: { background: '#121613', color: '#f1f5f9' } }} />
          <Routes>
            <Route path="/" element={<SystemStatusPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/account" element={<Navigate to="/dashboard/profile" replace />} />

            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardHomePage />} />
              <Route path="analysis-center" element={<AnalysisCenterPage />} />
              <Route path="scan-history" element={<ScanHistoryPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="threat-intelligence" element={<ComingSoonPage />} />
              <Route path="ai-assistant" element={<ComingSoonPage />} />
              <Route path="phishing-simulator" element={<ComingSoonPage />} />
              <Route path="reports" element={<ComingSoonPage />} />
              <Route path="settings" element={<ComingSoonPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
