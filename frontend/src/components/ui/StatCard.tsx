import { useEffect, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { useMotionValue, useSpring, useTransform } from 'framer-motion';
import { Card } from './Card';

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: number;
  accentClassName?: string;
}

function CountUp({ value }: { value: number }) {
  const motionValue = useMotionValue(0);
  const spring = useSpring(motionValue, { stiffness: 90, damping: 20 });
  const rounded = useTransform(spring, (v) => Math.round(v).toLocaleString());
  const [display, setDisplay] = useState('0');

  useEffect(() => {
    motionValue.set(value);
  }, [value, motionValue]);

  useEffect(() => rounded.on('change', (v) => setDisplay(v)), [rounded]);

  return <>{display}</>;
}

export function StatCard({ icon: Icon, label, value, accentClassName = 'text-brand' }: StatCardProps) {
  return (
    <Card className="flex items-center gap-3">
      <div className={`rounded-lg bg-surface-hover p-2 ${accentClassName}`}>
        <Icon size={18} />
      </div>
      <div>
        <p className="text-lg font-semibold text-slate-100">
          <CountUp value={value} />
        </p>
        <p className="text-xs text-slate-500">{label}</p>
      </div>
    </Card>
  );
}
