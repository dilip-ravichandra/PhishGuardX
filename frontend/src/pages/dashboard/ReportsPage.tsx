import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { FileDown, FileSpreadsheet, BrainCircuit, Loader2, FileBarChart } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import toast from 'react-hot-toast';
import { downloadFile, usePreferences, useReportSummary } from '../../features/platform/api';
import { Card } from '../../components/ui/Card';
import { StatCard } from '../../components/ui/StatCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { extractErrorMessage } from '../../utils/error-message';
import { ScanLine, Bug, AlertTriangle, ShieldCheck, Gauge, Radar } from 'lucide-react';

const RANGES = [7, 30, 90] as const;
const BUCKET_COLORS = ['#22c55e', '#84cc16', '#f59e0b', '#f97316', '#ef4444'];
const tooltipStyle = { background: '#121613', border: '1px solid #1f2622', borderRadius: 8, fontSize: 12 };

export function ReportsPage() {
  const prefs = usePreferences();
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const appliedPref = useRef(false);
  useEffect(() => {
    // "Weekly digest view" preference: open on the 7-day range
    if (prefs && !appliedPref.current) {
      appliedPref.current = true;
      if (prefs.weeklyDigest) setDays(7);
    }
  }, [prefs]);
  const summary = useReportSummary(days);
  const [downloading, setDownloading] = useState<'pdf' | 'csv' | null>(null);
  const s = summary.data;

  async function download(kind: 'pdf' | 'csv') {
    setDownloading(kind);
    try {
      await downloadFile(kind === 'pdf' ? `/reports/export.pdf?days=${days}` : '/reports/export.csv', `phishguardx-report.${kind}`);
      toast.success(`${kind.toUpperCase()} downloaded`);
    } catch (err) {
      toast.error(extractErrorMessage(err) ?? 'Download failed');
    } finally {
      setDownloading(null);
    }
  }

  const series = s?.series.map((p) => ({
    ...p,
    label: new Date(p.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  }));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold text-slate-100">Reports</h1>
          <p className="text-sm text-slate-500">Your security posture over time, ready to export.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex rounded-lg border border-border bg-surface-raised p-1">
            {RANGES.map((r) => (
              <button key={r} type="button" onClick={() => setDays(r)} className={`relative z-10 rounded-md px-3 py-1 text-xs transition ${days === r ? 'text-brand' : 'text-slate-400 hover:text-slate-200'}`}>
                {days === r && <motion.span layoutId="range-pill" className="absolute inset-0 -z-10 rounded-md bg-brand/15" />}
                {r} days
              </button>
            ))}
          </div>
          <button type="button" onClick={() => download('csv')} disabled={!!downloading} className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs text-slate-300 transition hover:border-slate-600 disabled:opacity-50">
            {downloading === 'csv' ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />} Export CSV
          </button>
          <button type="button" onClick={() => download('pdf')} disabled={!!downloading} className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-emerald-500 px-3 py-2 text-xs font-medium text-white transition hover:from-emerald-500 hover:to-emerald-400 disabled:opacity-50">
            {downloading === 'pdf' ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />} Download PDF report
          </button>
        </div>
      </div>

      {summary.isLoading && (
        <Card className="flex items-center justify-center gap-2 py-16 text-sm text-slate-400"><Loader2 className="animate-spin text-brand" size={18} /> Building report...</Card>
      )}

      {s && (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
            <StatCard icon={ScanLine} label="Emails scanned" value={s.totals.total} />
            <StatCard icon={Bug} label="Phishing" value={s.totals.phishing} accentClassName="text-red-400" />
            <StatCard icon={AlertTriangle} label="Suspicious" value={s.totals.suspicious} accentClassName="text-amber-400" />
            <StatCard icon={ShieldCheck} label="Safe" value={s.totals.legitimate} />
            <StatCard icon={Gauge} label="Avg risk score" value={s.totals.avgRisk} accentClassName="text-cyan-400" />
            <StatCard icon={Radar} label="Threat lookups" value={s.threatLookups.total} accentClassName="text-violet-400" />
          </div>

          {s.totals.total === 0 ? (
            <Card><EmptyState icon={FileBarChart} title={`No scans in the last ${days} days`} description="Scan emails in the Analysis Center or with the browser extension to populate this report." /></Card>
          ) : (
            <>
              <Card>
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="text-sm font-medium text-slate-300">Detections per day</h2>
                  <span className="text-xs text-slate-500">Threat detection rate <b className="text-slate-300">{s.totals.detectionRate}%</b></span>
                </div>
                <ResponsiveContainer width="100%" height={240}>
                  <AreaChart data={series} margin={{ left: -20, right: 8, top: 8 }}>
                    <defs>
                      {[['p', '#ef4444'], ['s', '#f59e0b'], ['l', '#22c55e']].map(([id, c]) => (
                        <linearGradient key={id} id={`rep-${id}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={c} stopOpacity={0.45} />
                          <stop offset="95%" stopColor={c} stopOpacity={0} />
                        </linearGradient>
                      ))}
                    </defs>
                    <CartesianGrid vertical={false} stroke="#1f2622" />
                    <XAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} interval={Math.max(0, Math.floor(days / 7))} />
                    <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Area type="monotone" stackId="1" dataKey="legitimate" name="Safe" stroke="#22c55e" fill="url(#rep-l)" strokeWidth={2} />
                    <Area type="monotone" stackId="1" dataKey="suspicious" name="Suspicious" stroke="#f59e0b" fill="url(#rep-s)" strokeWidth={2} />
                    <Area type="monotone" stackId="1" dataKey="phishing" name="Phishing" stroke="#ef4444" fill="url(#rep-p)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </Card>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Card>
                  <h2 className="mb-2 text-sm font-medium text-slate-300">Risk score distribution</h2>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={s.riskBuckets} margin={{ left: -20, right: 8, top: 8 }}>
                      <CartesianGrid vertical={false} stroke="#1f2622" />
                      <XAxis dataKey="bucket" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                      <Bar dataKey="count" name="Emails" radius={[4, 4, 0, 0]}>
                        {s.riskBuckets.map((b, i) => <Cell key={b.bucket} fill={BUCKET_COLORS[i]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </Card>

                <Card>
                  <h2 className="mb-3 text-sm font-medium text-slate-300">Most frequent risk indicators</h2>
                  {s.topIndicators.length === 0 ? (
                    <p className="text-sm text-slate-500">No indicators in this period.</p>
                  ) : (
                    <ul className="flex flex-col gap-2.5">
                      {s.topIndicators.map((ind, i) => {
                        const max = s.topIndicators[0].count;
                        return (
                          <li key={ind.label}>
                            <div className="mb-1 flex justify-between text-xs"><span className="truncate pr-2 text-slate-300">{ind.label}</span><span className="tabular-nums text-slate-500">{ind.count}</span></div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-surface-hover">
                              <motion.div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-red-500" initial={{ width: 0 }} animate={{ width: `${(ind.count / max) * 100}%` }} transition={{ duration: 0.6, delay: i * 0.05 }} />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Card>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Card>
                  <h2 className="mb-3 text-sm font-medium text-slate-300">Riskiest sender domains</h2>
                  {s.topSenderDomains.length === 0 ? (
                    <p className="text-sm text-slate-500">No risky senders in this period.</p>
                  ) : (
                    <table className="w-full text-sm">
                      <thead><tr className="border-b border-border text-left text-xs text-slate-500"><th className="pb-2 font-medium">Domain</th><th className="pb-2 font-medium">Emails</th><th className="pb-2 font-medium">Avg risk</th></tr></thead>
                      <tbody>
                        {s.topSenderDomains.map((d) => (
                          <tr key={d.domain} className="border-b border-border/40">
                            <td className="py-2 pr-2 font-mono text-xs text-slate-300">{d.domain}</td>
                            <td className="py-2 text-slate-400">{d.count}</td>
                            <td className={`py-2 font-medium ${d.avgRisk >= 70 ? 'text-red-400' : 'text-amber-400'}`}>{d.avgRisk}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </Card>

                <Card>
                  <h2 className="mb-3 flex items-center gap-2 text-sm font-medium text-slate-300"><BrainCircuit size={15} className="text-brand" /> Detection model</h2>
                  <p className="font-mono text-xs text-slate-400">{s.model.active}</p>
                  {s.model.accuracy != null ? (
                    <div className="mt-3 grid grid-cols-3 gap-3">
                      {[
                        ['Accuracy', `${(s.model.accuracy * 100).toFixed(1)}%`],
                        ['F1 score', s.model.f1?.toFixed(3)],
                        ['ROC-AUC', s.model.rocAuc?.toFixed(4)]
                      ].map(([k, v]) => (
                        <div key={k} className="rounded-lg border border-border bg-surface p-3 text-center">
                          <p className="font-display text-lg font-semibold text-brand">{v}</p>
                          <p className="text-[11px] text-slate-500">{k}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-slate-500">Model metrics unavailable - is the AI service running?</p>
                  )}
                  {s.model.trainedOn && <p className="mt-3 text-xs text-slate-500">Trained on {s.model.trainedOn}; metrics measured on a held-out test split.</p>}
                  <p className="mt-2 text-xs text-slate-500">Awareness training: {s.training.attempts} quiz attempt(s), best {s.training.best}%.</p>
                </Card>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
