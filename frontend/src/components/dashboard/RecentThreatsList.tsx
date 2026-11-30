import { AlertTriangle } from 'lucide-react';
import { motion } from 'framer-motion';
import type { ScanResult } from '../../features/scanning/api';
import { RiskBadge } from '../ui/RiskBadge';
import { EmptyState } from '../ui/EmptyState';

interface RecentThreatsListProps {
  scans: ScanResult[];
}

export function RecentThreatsList({ scans }: RecentThreatsListProps) {
  if (scans.length === 0) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="No scans yet"
        description="Scan an email in the Analysis Center to see threats here."
      />
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {scans.slice(0, 5).map((scan, i) => (
        <motion.li
          key={scan.scanId}
          initial={{ opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.3, delay: i * 0.05 }}
          className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-surface px-3 py-2"
        >
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-200">
              {scan.emailMetadata.subject || '(No subject)'}
            </p>
            <p className="truncate text-xs text-slate-500">{scan.emailMetadata.sender || 'Unknown sender'}</p>
          </div>
          <RiskBadge verdict={scan.prediction} />
        </motion.li>
      ))}
    </ul>
  );
}
