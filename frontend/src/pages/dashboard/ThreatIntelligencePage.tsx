import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Globe2, Radar, FileWarning, Loader2 } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import toast from 'react-hot-toast';
import {
  fetchThreatLookup,
  useThreatHistory,
  useThreatLookup,
  type AttachmentReport,
  type ThreatReport
} from '../../features/platform/api';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { RiskBadge } from '../../components/ui/RiskBadge';
import { EmptyState } from '../../components/ui/EmptyState';
import { AttachmentReportPanel, ThreatReportPanel } from '../../components/shared/ThreatReportPanel';
import { extractErrorMessage } from '../../utils/error-message';

const EXAMPLES = ['paypa1-secure-login.xyz', 'http://192.0.2.10/login.php', 'bit.ly/3xYz', 'google.com', 'support@micros0ft-help.com'];
const PIE_COLORS = { malicious: '#ef4444', suspicious: '#f59e0b', clean: '#22c55e' };

export function ThreatIntelligencePage() {
  const [indicator, setIndicator] = useState('');
  const [report, setReport] = useState<{ kind: 'indicator' | 'file'; data: ThreatReport | AttachmentReport } | null>(null);
  const lookup = useThreatLookup();
  const history = useThreatHistory();
  const [loadingId, setLoadingId] = useState<string | null>(null);

  async function run(value = indicator) {
    if (!value.trim()) {
      toast.error('Enter a URL, domain, IP or email address');
      return;
    }
    setIndicator(value);
    try {
      const data = await lookup.mutateAsync(value.trim());
      setReport({ kind: 'indicator', data });
    } catch (err) {
      toast.error(extractErrorMessage(err) ?? 'Lookup failed');
    }
  }

  async function openHistory(id: string) {
    setLoadingId(id);
    try {
      const res = await fetchThreatLookup(id);
      setReport({ kind: res.kind, data: res.report });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      toast.error(extractErrorMessage(err) ?? 'Could not load lookup');
    } finally {
      setLoadingId(null);
    }
  }

  const counts = history.data?.counts;
  const pieData = counts
    ? (['malicious', 'suspicious', 'clean'] as const).map((k) => ({ name: k, value: counts[k] })).filter((d) => d.value > 0)
    : [];

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-display text-xl font-semibold text-slate-100">Threat Intelligence</h1>
        <p className="text-sm text-slate-500">
          Live reputation for URLs, domains, IPs and sender addresses — DNS, SPF/DMARC, domain age (RDAP), look-alike brand detection and optional VirusTotal / AbuseIPDB.
        </p>
      </div>

      <Card>
        <form
          className="flex flex-col gap-3 md:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
        >
          <div className="flex flex-1 items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 focus-within:border-brand/60">
            <Search size={16} className="text-slate-500" />
            <input
              value={indicator}
              onChange={(e) => setIndicator(e.target.value)}
              placeholder="e.g. https://suspicious-site.xyz/login, example.com, 8.8.8.8, someone@domain.com"
              className="flex-1 bg-transparent text-sm text-slate-200 placeholder:text-slate-600 outline-none"
            />
          </div>
          <Button type="submit" isLoading={lookup.isPending} className="flex items-center justify-center gap-2">
            <Radar size={15} /> Analyze
          </Button>
        </form>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">Try:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => run(ex)}
              className="rounded-full border border-border px-2.5 py-1 text-xs text-slate-400 transition hover:border-brand/50 hover:text-brand"
            >
              {ex}
            </button>
          ))}
        </div>
      </Card>

      <AnimatePresence mode="wait">
        {lookup.isPending && (
          <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Card className="flex items-center justify-center gap-3 py-10 text-sm text-slate-400">
              <Loader2 className="animate-spin text-brand" size={18} /> Querying DNS, RDAP and reputation sources...
            </Card>
          </motion.div>
        )}
        {!lookup.isPending && report && (
          <motion.div key={report.data.checkedAt} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            {report.kind === 'file' ? (
              <AttachmentReportPanel report={report.data as AttachmentReport} />
            ) : (
              <ThreatReportPanel report={report.data as ThreatReport} />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <h2 className="mb-2 text-sm font-medium text-slate-300">Lookup verdicts</h2>
          {pieData.length ? (
            <div className="relative">
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={74} paddingAngle={3} stroke="none">
                    {pieData.map((d) => (
                      <Cell key={d.name} fill={PIE_COLORS[d.name]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: '#121613', border: '1px solid #1f2622', borderRadius: 8, fontSize: 12 }} itemStyle={{ color: '#e2e8f0' }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-bold text-slate-100">{counts?.total}</span>
                <span className="text-[10px] text-slate-500">Lookups</span>
              </div>
            </div>
          ) : (
            <EmptyState icon={Globe2} title="No lookups yet" description="Analyze a URL or domain to start building your threat history." />
          )}
        </Card>

        <Card className="lg:col-span-2">
          <h2 className="mb-2 text-sm font-medium text-slate-300">Recent lookups</h2>
          {history.data?.items.length ? (
            <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto pr-1">
              {history.data.items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => openHistory(item.id)}
                    className="flex w-full items-center justify-between gap-3 rounded-lg border border-border/60 bg-surface px-3 py-2 text-left transition hover:border-slate-600"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {item.kind === 'file' ? <FileWarning size={14} className="text-slate-500" /> : <Globe2 size={14} className="text-slate-500" />}
                      <span className="truncate text-sm text-slate-200">{item.indicator}</span>
                      <span className="text-[10px] uppercase text-slate-600">{item.indicatorType}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      {loadingId === item.id && <Loader2 size={14} className="animate-spin text-slate-500" />}
                      <span className="text-xs tabular-nums text-slate-500">{item.score}</span>
                      <RiskBadge verdict={item.verdict} />
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={Radar} title="Nothing here yet" description="Your URL, domain, IP and attachment checks will appear here." />
          )}
        </Card>
      </div>
    </div>
  );
}
