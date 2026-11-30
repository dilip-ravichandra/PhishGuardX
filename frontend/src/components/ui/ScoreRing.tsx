import { motion } from 'framer-motion';

interface ScoreRingProps {
  value: number | null;
  size?: number;
}

const RADIUS = 42;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function ringColour(value: number): string {
  if (value < 50) return '#ef4444';
  if (value < 75) return '#f59e0b';
  return '#22c55e';
}

export function ScoreRing({ value, size = 120 }: ScoreRingProps) {
  const hasData = value !== null;
  const clamped = hasData ? Math.max(0, Math.min(100, value)) : 0;
  const offset = CIRCUMFERENCE - (clamped / 100) * CIRCUMFERENCE;
  const colour = hasData ? ringColour(clamped) : '#22c55e';

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} className="-rotate-90">
        <circle cx="50" cy="50" r={RADIUS} fill="none" stroke="#1f2622" strokeWidth="8" />
        {hasData && (
          <motion.circle
            cx="50"
            cy="50"
            r={RADIUS}
            fill="none"
            stroke={colour}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            initial={{ strokeDashoffset: CIRCUMFERENCE }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 1, ease: 'easeOut' }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <motion.span
          key={clamped}
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.5, duration: 0.3 }}
          className="text-2xl font-bold text-slate-100"
        >
          {hasData ? clamped : '—'}
        </motion.span>
        <span className="text-[10px] text-slate-500">{hasData ? '/ 100' : 'No scans yet'}</span>
      </div>
    </div>
  );
}
