interface RiskScoreBarProps {
  score: number;
  size?: 'sm' | 'lg';
}

function colourForScore(score: number): string {
  if (score >= 70) return 'bg-red-500';
  if (score >= 40) return 'bg-amber-400';
  return 'bg-brand';
}

function labelForScore(score: number): string {
  if (score >= 70) return 'High Risk';
  if (score >= 40) return 'Medium Risk';
  return 'Low Risk';
}

export function RiskScoreBar({ score, size = 'sm' }: RiskScoreBarProps) {
  const colour = colourForScore(score);
  const label = labelForScore(score);
  const clamped = Math.max(0, Math.min(100, score));

  if (size === 'lg') {
    return (
      <div className="flex flex-col items-center gap-2">
        <div className="relative flex h-24 w-24 items-center justify-center rounded-full border-4 border-surface-hover">
          <span className="text-3xl font-bold text-slate-100">{clamped}</span>
        </div>
        <span className={`text-sm font-medium ${score >= 70 ? 'text-red-400' : score >= 40 ? 'text-amber-400' : 'text-brand'}`}>
          {label}
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-hover">
        <div className={`h-full rounded-full transition-all ${colour}`} style={{ width: `${clamped}%` }} />
      </div>
      <span className="w-8 text-right text-xs tabular-nums text-slate-400">{clamped}</span>
    </div>
  );
}
