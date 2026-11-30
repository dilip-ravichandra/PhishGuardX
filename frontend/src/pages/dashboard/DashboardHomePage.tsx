import { ScanLine, ShieldCheck, AlertTriangle, Bug, Puzzle, Send } from 'lucide-react';
import { motion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useDashboardStats, useScanHistory } from '../../features/scanning/api';
import { Card } from '../../components/ui/Card';
import { StatCard } from '../../components/ui/StatCard';
import { ScoreRing } from '../../components/ui/ScoreRing';
import { ThreatTrendChart } from '../../components/dashboard/ThreatTrendChart';
import { RiskDistributionChart } from '../../components/dashboard/RiskDistributionChart';
import { RecentThreatsList } from '../../components/dashboard/RecentThreatsList';
import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { useExtensionStatus } from '../../utils/extension';

export function DashboardHomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const extensionVersion = useExtensionStatus();
  const [quickAsk, setQuickAsk] = useState('');
  const statsQuery = useDashboardStats();
  // Pull the most recent scans (backend caps limit at 50) to drive the
  // 30-day trend chart and the "Recent Threats" list from real data instead
  // of a placeholder.
  const historyQuery = useScanHistory(1, 50);
  const stats = statsQuery.data;
  const scans = historyQuery.data?.scans ?? [];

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
        <motion.div initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3 }}>
          <h1 className="font-display text-xl font-semibold text-slate-100">
            Welcome back, {user?.name?.split(' ')[0]} 👋
          </h1>
          <p className="text-sm text-slate-500">Here&apos;s what&apos;s happening with your security today.</p>
        </motion.div>
        <Card className="flex items-center gap-2 px-4 py-2">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand opacity-70" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-brand" />
          </span>
          <span className="text-xs font-medium uppercase tracking-wide text-brand">Protection active</span>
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
          <ThreatTrendChart scans={scans} days={30} />
        </Card>

        <Card>
          <h2 className="mb-2 text-sm font-medium text-slate-300">Risk Distribution</h2>
          {stats ? <RiskDistributionChart stats={stats} /> : null}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-medium text-slate-300">Recent Threats</h2>
            <Link to="/dashboard/scan-history" className="text-xs text-brand hover:underline">View All</Link>
          </div>
          <RecentThreatsList scans={scans} />
        </Card>

        <Card>
          <h2 className="mb-2 text-sm font-medium text-slate-300">Extension Status</h2>
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              {extensionVersion && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand opacity-60" />}
              <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${extensionVersion ? 'bg-brand' : 'bg-slate-600'}`} />
            </span>
            <Puzzle size={16} className={extensionVersion ? 'text-brand' : 'text-slate-500'} />
            <span className="text-sm text-slate-300">{extensionVersion ? `Connected · v${extensionVersion}` : 'Not detected in this browser'}</span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {extensionVersion
              ? 'Open any email in Gmail or Outlook web and click "Scan with PhishGuardX".'
              : 'Load the extension/ folder via chrome://extensions → Load unpacked.'}{' '}
            <Link to="/dashboard/settings" className="text-brand hover:underline">Setup guide</Link>
          </p>
        </Card>
      </div>

      <Card>
        <h2 className="mb-2 text-sm font-medium text-slate-300">AI Assistant (Quick Ask)</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (quickAsk.trim()) navigate(`/dashboard/ai-assistant?q=${encodeURIComponent(quickAsk.trim())}`);
          }}
          className="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 focus-within:border-brand/60"
        >
          <input
            type="text"
            value={quickAsk}
            onChange={(e) => setQuickAsk(e.target.value)}
            placeholder="Ask anything about email security, or paste a link to check..."
            className="flex-1 bg-transparent text-sm text-slate-200 placeholder:text-slate-600 outline-none"
          />
          <button type="submit" className="text-slate-500 transition hover:text-brand" aria-label="Ask">
            <Send size={16} />
          </button>
        </form>
      </Card>
    </div>
  );
}
