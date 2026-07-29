import { useState } from 'react';
import { History, ChevronLeft, ChevronRight } from 'lucide-react';
import { useScanHistory, useScanById } from '../../features/scanning/api';
import { RiskBadge } from '../../components/ui/RiskBadge';
import { RiskScoreBar } from '../../components/ui/RiskScoreBar';
import { ScanResultPanel } from '../../components/shared/ScanResultPanel';
import { EmptyState } from '../../components/ui/EmptyState';
import { Card } from '../../components/ui/Card';

export function ScanHistoryPage() {
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const historyQuery = useScanHistory(page);
  const detailQuery = useScanById(selectedId);

  if (selectedId && detailQuery.data) {
    return (
      <div className="flex flex-col gap-4">
        <button
          type="button"
          onClick={() => setSelectedId(null)}
          className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200 w-fit"
        >
          <ChevronLeft size={16} />
          Back to Scan History
        </button>
        <ScanResultPanel result={detailQuery.data} onRescan={() => setSelectedId(null)} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-slate-100">Scan History</h1>

      <Card>
        {historyQuery.isLoading && (
          <div className="py-8 text-center text-sm text-slate-500">Loading scan history...</div>
        )}

        {historyQuery.isError && (
          <div className="py-8 text-center text-sm text-red-400">
            Failed to load history. Please try again.
          </div>
        )}

        {historyQuery.data && historyQuery.data.scans.length === 0 && (
          <EmptyState
            icon={History}
            title="No scans yet"
            description="Head to the Analysis Center to scan your first email."
          />
        )}

        {historyQuery.data && historyQuery.data.scans.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className="pb-2 pr-4 font-medium text-slate-500">Item</th>
                    <th className="pb-2 pr-4 font-medium text-slate-500">Type</th>
                    <th className="pb-2 pr-4 font-medium text-slate-500">Result</th>
                    <th className="pb-2 pr-4 font-medium text-slate-500 w-32">Risk Score</th>
                    <th className="pb-2 font-medium text-slate-500">Time</th>
                  </tr>
                </thead>
                <tbody>
                  {historyQuery.data.scans.map((scan) => (
                    <tr
                      key={scan.scanId}
                      onClick={() => setSelectedId(scan.scanId)}
                      className="cursor-pointer border-b border-border/50 hover:bg-surface-hover transition-colors"
                    >
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-200 truncate max-w-[200px]">
                          {scan.emailMetadata.subject || '(No subject)'}
                        </p>
                        <p className="text-xs text-slate-500 truncate max-w-[200px]">
                          {scan.emailMetadata.sender || 'Unknown sender'}
                        </p>
                      </td>
                      <td className="py-3 pr-4">
                        <span className="rounded-md bg-surface-hover px-2 py-0.5 text-xs text-slate-400">
                          Email
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <RiskBadge verdict={scan.prediction} />
                      </td>
                      <td className="py-3 pr-4 w-32">
                        <RiskScoreBar score={scan.riskScore} />
                      </td>
                      <td className="py-3 text-xs text-slate-500">
                        {new Date(scan.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {historyQuery.data.totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between text-sm">
                <p className="text-slate-500">
                  Page {page} of {historyQuery.data.totalPages} ({historyQuery.data.total} scans)
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page === 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-slate-400 hover:text-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft size={14} /> Prev
                  </button>
                  <button
                    type="button"
                    disabled={page >= historyQuery.data.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-slate-400 hover:text-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
