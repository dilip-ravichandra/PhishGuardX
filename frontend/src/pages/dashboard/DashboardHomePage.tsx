import { ScanLine, ShieldCheck, AlertTriangle, Bug, TrendingUp, Puzzle, Send } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDashboardStats } from '../../features/scanning/api';
import { Card } from '../../components/ui/Card';
import { StatCard } from '../../components/ui/StatCard';
import { ScoreRing } from '../../components/ui/ScoreRing';
import { EmptyState } from '../../components/ui/EmptyState';
import { Link } from 'react-router-dom';

export function DashboardHomePage() {
  const { user } = useAuth();
  const statsQuery = useDashboardStats();
  const stats = statsQuery.data;

  // Security score: 100 − weighted penalty for threats detected.
  // Real formula per Vol5 §32 will be richer; this is a reasonable proxy
  // until the full ML-scored threat feed exists.
  const securityScore = stats && stats.total > 0
    ? Math.max(
        0,
        Math.round(100 - (stats.phishing / stats.total) * 60 - (stats.suspicious / stats.total) * 20)
      )
    : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">
            Welcome back, {user?.name?.split(' ')[0]} 👋
          </h1>
          <p className="text-sm text-slate-500">Here&apos;s what&apos;s happening with your security today.</p>
        </div>
        <Card className="flex items-center gap-2 px-4 py-2">
          <span className="text-xs font-medium uppercase tracking-wide text-brand">Free Plan</span>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
        <Card className="flex flex-col items-center justify-center gap-2 md:col-span-1">
          <ScoreRing value={securityScore} />
          <p className="text-xs text-slate-500">Security Score</p>
        </Card>

        <div className="grid grid-cols-2 gap-4 md:col-span-4 md:grid-cols-4">
          <StatCard icon={ScanLine} label="Total Scans" value={stats?.total ?? 0} />
          <StatCard icon={ShieldCheck} label="Safe" value={stats?.legitimate ?? 0} />
          <StatCard icon={AlertTriangle} label="Suspicious" value={stats?.suspicious ?? 0} accentClassName="text-amber-400" />
          <StatCard icon={Bug} label="Phishing" value={stats?.phishing ?? 0} accentClassName="text-red-400" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-2 text-sm font-medium text-slate-300">Threat Trend (Last 30 Days)</h2>
          <EmptyState
            icon={TrendingUp}
            title="Charts available in a future milestone"
            description="Trend visualisation with Recharts is planned for the Reports milestone."
          />
        </Card>

        <Card>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-medium text-slate-300">Recent Threats</h2>
            <Link to="/dashboard/scan-history" className="text-xs text-brand hover:underline">View All</Link>
          </div>
          <EmptyState
            icon={AlertTriangle}
            title={stats?.total ? 'See full history' : 'No scans yet'}
            description={stats?.total
              ? 'Click "View All" to see your complete scan history.'
              : 'Scan an email in the Analysis Center to see threats here.'}
          />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 text-sm font-medium text-slate-300">Extension Status</h2>
          <div className="flex items-center gap-2">
            <Puzzle size={16} className="text-slate-500" />
            <span className="text-sm text-slate-400">Not installed</span>
          </div>
          <p className="mt-1 text-xs text-slate-600">Browser extension planned for Milestone 8.</p>
        </Card>

        <Card>
          <h2 className="mb-2 text-sm font-medium text-slate-300">AI Assistant (Quick Ask)</h2>
          <div className="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2">
            <input
              type="text"
              disabled
              placeholder="Ask anything about email security..."
              title="AI Assistant is not yet available"
              className="flex-1 bg-transparent text-sm text-slate-400 placeholder:text-slate-600 outline-none disabled:cursor-not-allowed"
            />
            <Send size={16} className="text-slate-600" />
          </div>
        </Card>
      </div>
    </div>
  );
}
