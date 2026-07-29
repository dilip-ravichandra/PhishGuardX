import { Download, RefreshCw } from 'lucide-react';
import type { ScanResult } from '../../features/scanning/api';
import { RiskBadge } from '../ui/RiskBadge';
import { RiskScoreBar } from '../ui/RiskScoreBar';
import { IndicatorList } from './IndicatorList';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';

interface ScanResultPanelProps {
  result: ScanResult;
  onRescan?: () => void;
}

export function ScanResultPanel({ result, onRescan }: ScanResultPanelProps) {
  const { emailMetadata: meta, riskIndicators, riskScore, prediction, confidence, modelVersion } = result;

  return (
    <div className="flex flex-col gap-4">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            {meta.subject || '(No subject)'}
          </h2>
          <p className="text-sm text-slate-500">From: {meta.sender || 'Unknown'}</p>
        </div>
        <div className="flex items-center gap-2">
          <RiskBadge verdict={prediction} size="md" />
          {onRescan && (
            <Button onClick={onRescan} className="flex items-center gap-1.5 !bg-surface-hover text-slate-300 hover:!bg-surface-raised">
              <RefreshCw size={14} />
              Rescan
            </Button>
          )}
          <Button className="flex items-center gap-1.5">
            <Download size={14} />
            Download Report
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Risk Score */}
        <Card className="flex flex-col items-center gap-3 justify-center">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Risk Score</p>
          <RiskScoreBar score={riskScore} size="lg" />
          <p className="text-xs text-slate-500">
            Confidence: {Math.round(confidence * 100)}%
          </p>
          <p className="text-[10px] text-slate-600">Model: {modelVersion}</p>
        </Card>

        {/* Risk Indicators */}
        <Card className="lg:col-span-2">
          <h3 className="mb-3 text-sm font-medium text-slate-300">
            Risk Indicators ({riskIndicators.length})
          </h3>
          <IndicatorList indicators={riskIndicators} />
        </Card>
      </div>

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
        </div>
      </Card>

      {/* Threat Summary */}
      <Card>
        <h3 className="mb-3 text-sm font-medium text-slate-300">Threat Summary</h3>
        <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm md:grid-cols-3">
          <MetaRow label="Phishing Type" value="Email Analysis" />
          <MetaRow label="Risk Score" value={`${riskScore} / 100`} />
          <MetaRow label="Verdict" value={prediction.charAt(0).toUpperCase() + prediction.slice(1)} />
          <MetaRow label="Scanned" value={new Date(result.createdAt).toLocaleString()} />
        </div>
        <p className="mt-2 text-xs text-slate-600">
          SPF, DKIM, DMARC validation and domain reputation analysis will be added in a future milestone.
        </p>
      </Card>
    </div>
  );
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="font-medium text-slate-300 break-all">{value}</p>
    </div>
  );
}
