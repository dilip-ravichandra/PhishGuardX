import { motion } from 'framer-motion';
import { CheckCircle2, AlertTriangle, XCircle, Info, Globe2, Server, CalendarClock, ShieldCheck } from 'lucide-react';
import type { AttachmentReport, ThreatCheck, ThreatReport, ProviderStatus } from '../../features/platform/api';
import { Card } from '../ui/Card';
import { RiskBadge } from '../ui/RiskBadge';
import { ScoreRing } from '../ui/ScoreRing';

const STATUS_ICON = {
  pass: { icon: CheckCircle2, cls: 'text-brand' },
  warn: { icon: AlertTriangle, cls: 'text-amber-400' },
  fail: { icon: XCircle, cls: 'text-red-400' },
  info: { icon: Info, cls: 'text-slate-400' }
};

export function CheckList({ checks }: { checks: ThreatCheck[] }) {
  const ordered = [...checks].sort((a, b) => b.weight - a.weight);
  return (
    <ul className="flex flex-col gap-2">
      {ordered.map((c, i) => {
        const { icon: Icon, cls } = STATUS_ICON[c.status];
        return (
          <motion.li
            key={`${c.id}-${i}`}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.03 }}
            className="flex items-start gap-3 rounded-lg border border-border/70 bg-surface px-3 py-2"
          >
            <Icon size={16} className={`mt-0.5 flex-shrink-0 ${cls}`} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-slate-200">{c.label}</p>
                {c.weight > 0 && <span className="text-[10px] font-semibold text-slate-500">+{c.weight}</span>}
              </div>
              <p className="break-words text-xs text-slate-400">{c.detail}</p>
            </div>
          </motion.li>
        );
      })}
    </ul>
  );
}

function Providers({ providers }: { providers: ProviderStatus[] }) {
  if (!providers.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {providers.map((p) => (
        <span
          key={p.name}
          title={p.summary}
          className={`rounded-full border px-2.5 py-1 text-[11px] ${
            p.status === 'used'
              ? 'border-brand/40 text-brand'
              : p.status === 'error'
                ? 'border-red-500/40 text-red-400'
                : 'border-border text-slate-500'
          }`}
        >
          {p.name}: {p.summary}
        </span>
      ))}
    </div>
  );
}

function verdictToScore(score: number) {
  // ScoreRing shows "safety"; invert the threat score so green = good.
  return 100 - score;
}

export function ThreatReportPanel({ report }: { report: ThreatReport }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card className="flex flex-col items-center gap-3 text-center">
        <ScoreRing value={verdictToScore(report.score)} />
        <p className="text-xs text-slate-500">Safety score (threat score {report.score})</p>
        <RiskBadge verdict={report.verdict} size="md" />
        <p className="break-all text-sm font-medium text-slate-200">{report.host}</p>
        <p className="text-xs uppercase tracking-wide text-slate-500">{report.type} · {report.registrableDomain}</p>
      </Card>

      <Card className="lg:col-span-2">
        <h3 className="mb-3 text-sm font-medium text-slate-300">Checks ({report.checks.length})</h3>
        <CheckList checks={report.checks} />
      </Card>

      <Card className="lg:col-span-3">
        <div className="grid grid-cols-1 gap-4 text-sm md:grid-cols-3">
          <div>
            <p className="mb-1 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500"><Server size={13} /> DNS</p>
            <p className="text-slate-300">A: {report.dns.a.length ? report.dns.a.slice(0, 3).join(', ') : 'none'}</p>
            <p className="text-slate-300">MX: {report.dns.mx.length ? report.dns.mx.slice(0, 2).join(', ') : 'none'}</p>
          </div>
          <div>
            <p className="mb-1 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500"><ShieldCheck size={13} /> Email auth records</p>
            <p className="break-all text-slate-300">SPF: {report.dns.spf ?? '—'}</p>
            <p className="break-all text-slate-300">DMARC: {report.dns.dmarc ?? '—'}</p>
          </div>
          <div>
            <p className="mb-1 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500"><CalendarClock size={13} /> Registration (RDAP)</p>
            {report.whois ? (
              <>
                <p className="text-slate-300">Registered: {report.whois.registered ? new Date(report.whois.registered).toLocaleDateString() : 'unknown'}</p>
                <p className="text-slate-300">Age: {report.whois.ageDays != null ? `${report.whois.ageDays} days` : 'unknown'}</p>
                {report.whois.registrar && <p className="text-slate-400">{report.whois.registrar}</p>}
              </>
            ) : (
              <p className="text-slate-500">Not available</p>
            )}
          </div>
        </div>
        <div className="mt-4 flex items-center gap-2">
          <Globe2 size={13} className="text-slate-500" />
          <Providers providers={report.providers} />
        </div>
      </Card>
    </div>
  );
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function AttachmentReportPanel({ report }: { report: AttachmentReport }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card className="flex flex-col items-center gap-3 text-center">
        <ScoreRing value={verdictToScore(report.score)} />
        <p className="text-xs text-slate-500">Safety score (threat score {report.score})</p>
        <RiskBadge verdict={report.verdict} size="md" />
        <p className="break-all text-sm font-medium text-slate-200">{report.fileName}</p>
        <p className="text-xs text-slate-500">{report.detectedType} · {formatBytes(report.sizeBytes)}</p>
      </Card>
      <Card className="lg:col-span-2">
        <h3 className="mb-3 text-sm font-medium text-slate-300">Static analysis</h3>
        <CheckList checks={report.checks} />
        <div className="mt-4 space-y-1 rounded-lg border border-border bg-surface p-3 font-mono text-[11px] text-slate-400">
          <p className="break-all">SHA-256 {report.sha256}</p>
          <p className="break-all">MD5 {report.md5}</p>
        </div>
        <div className="mt-3">
          <Providers providers={report.providers} />
        </div>
      </Card>
    </div>
  );
}
