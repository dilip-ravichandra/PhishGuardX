import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ScanResult } from '../../features/scanning/api';

interface ThreatTrendChartProps {
  scans: ScanResult[];
  days?: number;
}

interface DayBucket {
  date: string;
  label: string;
  phishing: number;
  suspicious: number;
  legitimate: number;
}

/** Buckets real scan history into one row per day for the last N days. */
function buildDailyBuckets(scans: ScanResult[], days: number): DayBucket[] {
  const buckets = new Map<string, DayBucket>();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    buckets.set(key, {
      date: key,
      label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      phishing: 0,
      suspicious: 0,
      legitimate: 0
    });
  }

  for (const scan of scans) {
    const key = new Date(scan.createdAt).toISOString().slice(0, 10);
    const bucket = buckets.get(key);
    if (!bucket) continue; // outside the window
    if (scan.prediction === 'phishing') bucket.phishing += 1;
    else if (scan.prediction === 'suspicious') bucket.suspicious += 1;
    else bucket.legitimate += 1;
  }

  return Array.from(buckets.values());
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-surface-raised px-3 py-2 text-xs shadow-xl">
      <p className="mb-1 font-medium text-slate-300">{label}</p>
      {payload.map((entry) => (
        <p key={entry.name} style={{ color: entry.color }} className="flex items-center justify-between gap-3">
          <span className="capitalize">{entry.name}</span>
          <span className="font-semibold">{entry.value}</span>
        </p>
      ))}
    </div>
  );
}

export function ThreatTrendChart({ scans, days = 30 }: ThreatTrendChartProps) {
  const data = buildDailyBuckets(scans, days);

  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="fillPhishing" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#ef4444" stopOpacity={0.5} />
            <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="fillSuspicious" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.5} />
            <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="fillLegitimate" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#22c55e" stopOpacity={0.5} />
            <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="#1f2622" />
        <XAxis
          dataKey="label"
          tick={{ fill: '#64748b', fontSize: 11 }}
          axisLine={{ stroke: '#1f2622' }}
          tickLine={false}
          interval={Math.max(0, Math.floor(days / 6))}
        />
        <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} width={28} />
        <Tooltip content={<ChartTooltip />} />
        <Area type="monotone" dataKey="legitimate" name="Safe" stackId="1" stroke="#22c55e" fill="url(#fillLegitimate)" strokeWidth={2} />
        <Area type="monotone" dataKey="suspicious" name="Suspicious" stackId="1" stroke="#f59e0b" fill="url(#fillSuspicious)" strokeWidth={2} />
        <Area type="monotone" dataKey="phishing" name="Phishing" stackId="1" stroke="#ef4444" fill="url(#fillPhishing)" strokeWidth={2} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
