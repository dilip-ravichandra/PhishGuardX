import { useState, useRef } from 'react';
import { Mail, Globe2, Building2, QrCode, Paperclip, Upload, FileText } from 'lucide-react';
import toast from 'react-hot-toast';
import { useScanText, useScanEml } from '../../features/scanning/api';
import type { ScanResult } from '../../features/scanning/api';
import { ScanResultPanel } from '../../components/shared/ScanResultPanel';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';

type ScanTab = 'email' | 'url' | 'domain' | 'qrcode' | 'attachment';

const TABS: { id: ScanTab; label: string; icon: typeof Mail; available: boolean }[] = [
  { id: 'email', label: 'Email', icon: Mail, available: true },
  { id: 'url', label: 'URL', icon: Globe2, available: false },
  { id: 'domain', label: 'Domain', icon: Building2, available: false },
  { id: 'qrcode', label: 'QR Code', icon: QrCode, available: false },
  { id: 'attachment', label: 'Attachment', icon: Paperclip, available: false }
];

export function AnalysisCenterPage() {
  const [activeTab, setActiveTab] = useState<ScanTab>('email');
  const [pastedText, setPastedText] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const scanText = useScanText();
  const scanEml = useScanEml();

  const isLoading = scanText.isPending || scanEml.isPending;

  async function handleTextScan() {
    if (!pastedText.trim()) {
      toast.error('Please paste email content first');
      return;
    }
    try {
      const res = await scanText.mutateAsync(pastedText);
      setResult(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Scan failed');
    }
  }

  async function handleFile(file: File) {
    if (!file.name.toLowerCase().endsWith('.eml') && file.type !== 'text/plain') {
      toast.error('Please upload a .eml file');
      return;
    }
    try {
      const res = await scanEml.mutateAsync(file);
      setResult(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Scan failed');
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }

  function handleRescan() {
    setResult(null);
    setPastedText('');
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-100">Analysis Center</h1>
        <p className="text-sm text-slate-500">Scan and analyze Emails, URLs, Domains, QR Codes &amp; Attachments</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 rounded-lg border border-border bg-surface-raised p-1">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => { if (tab.available) setActiveTab(tab.id); }}
            disabled={!tab.available}
            title={tab.available ? undefined : 'Coming in a future milestone'}
            className={[
              'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors',
              activeTab === tab.id
                ? 'bg-brand/15 text-brand font-medium'
                : tab.available
                  ? 'text-slate-400 hover:text-slate-200'
                  : 'cursor-not-allowed text-slate-600'
            ].join(' ')}
          >
            <tab.icon size={15} />
            {tab.label}
            {!tab.available && (
              <span className="rounded bg-surface-hover px-1 text-[10px] text-slate-600">Soon</span>
            )}
          </button>
        ))}
      </div>

      {result ? (
        <ScanResultPanel result={result} onRescan={handleRescan} />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Drop zone */}
          <Card>
            <h2 className="mb-3 text-sm font-medium text-slate-300">
              How it works
            </h2>
            <ul className="mb-4 space-y-1.5 text-sm text-slate-400">
              <li className="flex items-center gap-2"><span className="text-brand">✓</span> Our AI will analyze the content</li>
              <li className="flex items-center gap-2"><span className="text-brand">✓</span> Check links, headers &amp; attachments</li>
              <li className="flex items-center gap-2"><span className="text-brand">✓</span> Verify domain reputation</li>
              <li className="flex items-center gap-2"><span className="text-brand">✓</span> Detect phishing indicators</li>
              <li className="flex items-center gap-2"><span className="text-brand">✓</span> Generate risk score &amp; report</li>
            </ul>

            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              className={[
                'flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-8 text-center transition-colors',
                dragOver ? 'border-brand bg-brand/5' : 'border-border hover:border-slate-600'
              ].join(' ')}
            >
              <Mail size={32} className="text-slate-600" strokeWidth={1.5} />
              <p className="text-sm text-slate-400">Drag &amp; drop your .eml file here</p>
              <p className="text-xs text-slate-600">or</p>
              <Button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5"
                isLoading={scanEml.isPending}
              >
                <Upload size={14} />
                Choose File
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".eml,text/plain"
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
              />
            </div>
          </Card>

          {/* Paste area */}
          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-medium text-slate-300">Paste Email Content</h2>
              <FileText size={16} className="text-slate-600" />
            </div>
            <textarea
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste email content here, or paste raw email headers + body..."
              rows={12}
              className="w-full resize-none rounded-lg border border-border bg-surface px-3 py-2 text-sm text-slate-300 outline-none focus:border-brand placeholder:text-slate-600"
            />
            <Button
              type="button"
              onClick={handleTextScan}
              isLoading={isLoading}
              className="mt-3 w-full"
            >
              Analyze Email
            </Button>
          </Card>
        </div>
      )}
    </div>
  );
}
