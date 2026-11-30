import { useState } from 'react';
import { Download, RefreshCw, Link2, ShieldCheck, ShieldAlert, ShieldQuestion, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import type { ScanResult, TechnicalAnalysis } from '../../features/scanning/api';
import { downloadFile, usePreferences } from '../../features/platform/api';
import { RiskBadge } from '../ui/RiskBadge';
import { RiskScoreBar } from '../ui/RiskScoreBar';
import { IndicatorList } from './IndicatorList';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { extractErrorMessage } from '../../utils/error-message';

interface ScanResultPanelProps {
  result: ScanResult;
  onRescan?: () => void;
}

function AuthPill({ label, value }: { label: string; value: string }) {
  const good = value === 'pass';
  const bad = ['fail', 'softfail', 'permerror'].includes(value);
  const Icon = good ? ShieldCheck : bad ? ShieldAlert : ShieldQuestion;
  const cls = good ? 'border-brand/40 text-brand' : bad ? 'border-red-500/40 text-red-400' : 'border-border text-slate-400';
  return (
    <span className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${cls}`}>
      <Icon size={13} /> {label}: {value}
    </span>
  );
}

function TechnicalCard({ tech }: { tech: TechnicalAnalysis }) {
  return (
    <Card>
      <h3 className="mb-3 text-sm font-medium text-slate-300">Technical Analysis</h3>
      <div className="flex flex-wrap gap-2">
        <AuthPill label="SPF" value={tech.authentication.spf} />
        <AuthPill label="DKIM" value={tech.authentication.dkim} />
        <AuthPill label="DMARC" value={tech.authentication.dmarc} />
      </div>
      <p className="mt-2 text-xs text-slate-500">
        {tech.authentication.source === 'headers'
          ? 'Read from the Authentication-Results header.'
          : 'No authentication headers in pasted text - upload the .eml file for SPF/DKIM/DMARC results. Sender domain records were checked live:'}
      </p>
      {tech.senderDomainRecords && (
        <div className="mt-2 grid grid-cols-1 gap-1 text-xs md:grid-cols-2">
          <p className="break-all text-slate-400">
            <span className="text-slate-500">@{tech.senderDomain} SPF:</span> {tech.senderDomainRecords.spf ?? <span className="text-amber-400">none published</span>}
          </p>
          <p className="break-all text-slate-400">
            <span className="text-slate-500">DMARC:</span> {tech.senderDomainRecords.dmarc ?? <span className="text-amber-400">none published</span>}
          </p>
        </div>
      )}
      {tech.displayNameSpoof && <p className="mt-2 text-xs text-red-400">{tech.displayNameSpoof}</p>}

      <h4 className="mb-2 mt-4 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500"><Link2 size={13} /> Links ({tech.links.length})</h4>
      {tech.links.length === 0 ? (
        <p className="text-sm text-slate-500">No links found in this email.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {tech.links.map((l) => (
            <li key={l.url} className="flex items-start justify-between gap-3 rounded-lg border border-border/60 bg-surface px-3 py-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-xs text-slate-300">{l.url}</p>
                {l.reasons.length > 0 && <p className="text-[11px] text-slate-500">{l.reasons.join(' · ')}</p>}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs tabular-nums text-slate-500">{l.score}</span>
                <RiskBadge verdict={l.verdict} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function ScanResultPanel({ result, onRescan }: ScanResultPanelProps) {
  const { emailMetadata: meta, riskIndicators, riskScore, prediction, confidence, modelVersion } = result;
  const prefs = usePreferences();
  const [downloading, setDownloading] = useState(false);
  const visibleIndicators = prefs?.showAiSignals === false ? riskIndicators.filter((i) => !i.label.startsWith('AI signal')) : riskIndicators;

  async function downloadReport() {
    setDownloading(true);
    try {
      await downloadFile(`/reports/scan/${result.scanId}.pdf`, `phishguardx-scan-${result.scanId}.pdf`);
    } catch (err) {
      toast.error(extractErrorMessage(err) ?? 'Could not download report');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">{meta.subject || '(No subject)'}</h2>
          <p className="text-sm text-slate-500">From: {meta.sender || 'Unknown'}</p>
        </div>
        <div className="flex items-center gap-2">
          <RiskBadge verdict={prediction} size="md" />
          {onRescan && (
            <Button onClick={onRescan} className="flex items-center gap-1.5 !bg-none !bg-surface-hover text-slate-300 hover:!bg-surface-raised">
              <RefreshCw size={14} />
              Rescan
            </Button>
          )}
          <Button onClick={downloadReport} disabled={downloading} className="flex items-center gap-1.5">
            {downloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            Download Report
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Risk Score */}
        <Card className="flex flex-col items-center justify-center gap-3">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Risk Score</p>
          <RiskScoreBar score={riskScore} size="lg" />
          <p className="text-xs text-slate-500">Confidence: {Math.round(confidence * 100)}%</p>
          <p className="text-[10px] text-slate-600">Model: {modelVersion}</p>
        </Card>

        {/* Risk Indicators */}
        <Card className="lg:col-span-2">
          <h3 className="mb-3 text-sm font-medium text-slate-300">Risk Indicators ({visibleIndicators.length})</h3>
          <IndicatorList indicators={visibleIndicators} />
        </Card>
      </div>

      {result.technicalAnalysis && <TechnicalCard tech={result.technicalAnalysis} />}

      {/* Email Metadata */}
      <Card>
        <h3 className="mb-3 text-sm font-medium text-slate-300">Email Details</h3>
        <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm md:grid-cols-3">
          <MetaRow label="Subject" value={meta.subject || '—'} />
          <MetaRow label="Sender" value={meta.sender || '—'} />
          <MetaRow label="Recipient" value={meta.recipient || '—'} />
          <MetaRow label="Date" value={meta.date ? new Date(meta.date).toLocaleString() : '—'} />
          <MetaRow label="Attachments" value={meta.hasAttachments ? 'Yes' : 'No'} />
          <MetaRow label="URLs found" value={String(meta.urlCount)} />
          <MetaRow label="Verdict" value={prediction.charAt(0).toUpperCase() + prediction.slice(1)} />
          <MetaRow label="Risk Score" value={`${riskScore} / 100`} />
          <MetaRow label="Scanned" value={new Date(result.createdAt).toLocaleString()} />
        </div>
      </Card>
    </div>
  );
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="break-all font-medium text-slate-300">{value}</p>
    </div>
  );
}
