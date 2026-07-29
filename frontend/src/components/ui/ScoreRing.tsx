interface ScoreRingProps {
  value: number | null;
  size?: number;
}

const RADIUS = 42;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function ScoreRing({ value, size = 120 }: ScoreRingProps) {
  const hasData = value !== null;
  const clamped = hasData ? Math.max(0, Math.min(100, value)) : 0;
  const offset = CIRCUMFERENCE - (clamped / 100) * CIRCUMFERENCE;

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} className="-rotate-90">
        <circle cx="50" cy="50" r={RADIUS} fill="none" stroke="#1f2622" strokeWidth="8" />
        {hasData && (
          <circle
            cx="50"
            cy="50"
            r={RADIUS}
            fill="none"
            stroke="#22c55e"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={offset}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold text-slate-100">{hasData ? clamped : '\u2014'}</span>
        <span className="text-[10px] text-slate-500">{hasData ? '/ 100' : 'No scans yet'}</span>
      </div>
    </div>
  );
}
