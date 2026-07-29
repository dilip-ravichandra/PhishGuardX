import type { RiskIndicator } from '../../features/scanning/api';

const SEVERITY_STYLES = {
  high: 'border-red-500/40 bg-red-500/10',
  medium: 'border-amber-500/40 bg-amber-500/10',
  low: 'border-slate-600 bg-surface-hover'
};

const SEVERITY_DOT = {
  high: 'bg-red-500',
  medium: 'bg-amber-400',
  low: 'bg-slate-500'
};

interface IndicatorListProps {
  indicators: RiskIndicator[];
}

export function IndicatorList({ indicators }: IndicatorListProps) {
  if (indicators.length === 0) {
    return <p className="text-sm text-slate-500">No risk indicators detected.</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      {indicators.map((ind, i) => (
        <div key={i} className={`rounded-lg border p-3 ${SEVERITY_STYLES[ind.severity] ?? SEVERITY_STYLES.low}`}>
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 flex-shrink-0 rounded-full ${SEVERITY_DOT[ind.severity] ?? 'bg-slate-500'}`} />
            <span className="text-sm font-medium text-slate-200">{ind.label}</span>
          </div>
          <p className="mt-1 pl-4 text-xs text-slate-400">{ind.explanation}</p>
        </div>
      ))}
    </div>
  );
}
