import type { LucideIcon } from 'lucide-react';
import { Card } from './Card';

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: number;
  accentClassName?: string;
}

export function StatCard({ icon: Icon, label, value, accentClassName = 'text-brand' }: StatCardProps) {
  return (
    <Card className="flex items-center gap-3">
      <div className={`rounded-lg bg-surface-hover p-2 ${accentClassName}`}>
        <Icon size={18} />
      </div>
      <div>
        <p className="text-lg font-semibold text-slate-100">{value.toLocaleString()}</p>
        <p className="text-xs text-slate-500">{label}</p>
      </div>
    </Card>
  );
}
