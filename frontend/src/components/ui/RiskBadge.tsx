interface RiskBadgeProps {
  verdict: 'phishing' | 'suspicious' | 'legitimate' | string;
  size?: 'sm' | 'md';
}

const STYLES: Record<string, string> = {
  phishing: 'bg-red-500/15 text-red-400 border-red-500/30',
  suspicious: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  legitimate: 'bg-emerald-500/15 text-brand border-emerald-500/30',
  malicious: 'bg-red-500/15 text-red-400 border-red-500/30',
  clean: 'bg-emerald-500/15 text-brand border-emerald-500/30'
};

const LABELS: Record<string, string> = {
  phishing: 'Phishing',
  suspicious: 'Suspicious',
  legitimate: 'Safe',
  malicious: 'Malicious',
  clean: 'Clean'
};

export function RiskBadge({ verdict, size = 'sm' }: RiskBadgeProps) {
  const key = verdict.toLowerCase();
  const style = STYLES[key] ?? 'bg-slate-500/15 text-slate-400 border-slate-500/30';
  const label = LABELS[key] ?? verdict;
  const padding = size === 'md' ? 'px-3 py-1 text-sm' : 'px-2 py-0.5 text-xs';

  return (
    <span className={`inline-flex items-center rounded-full border font-medium ${padding} ${style}`}>
      {label}
    </span>
  );
}
