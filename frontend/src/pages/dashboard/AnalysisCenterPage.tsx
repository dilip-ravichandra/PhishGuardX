import { useState, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Mail, Globe2, Building2, QrCode, Paperclip, Upload, FileText, Radar, Loader2, ScanLine } from 'lucide-react';
import toast from 'react-hot-toast';
import jsQR from 'jsqr';
import { useScanText, useScanEml } from '../../features/scanning/api';
import type { ScanResult } from '../../features/scanning/api';
import { useAttachmentScan, useThreatLookup, type AttachmentReport, type ThreatReport } from '../../features/platform/api';
import { ScanResultPanel } from '../../components/shared/ScanResultPanel';
import { AttachmentReportPanel, ThreatReportPanel } from '../../components/shared/ThreatReportPanel';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { extractErrorMessage } from '../../utils/error-message';

type ScanTab = 'email' | 'url' | 'domain' | 'qrcode' | 'attachment';

const TABS: { id: ScanTab; label: string; icon: typeof Mail }[] = [
  { id: 'email', label: 'Email', icon: Mail },
  { id: 'url', label: 'URL', icon: Globe2 },
  { id: 'domain', label: 'Domain', icon: Building2 },
  { id: 'qrcode', label: 'QR Code', icon: QrCode },
  { id: 'attachment', label: 'Attachment', icon: Paperclip }
];

type AnyResult =
  | { kind: 'email'; data: ScanResult }
  | { kind: 'indicator'; data: ThreatReport; qrText?: string }
  | { kind: 'file'; data: AttachmentReport };

/** Decode a QR code from an image file entirely in the browser. */
async function decodeQr(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(data, width, height, { inversionAttempts: 'attemptBoth' })?.data ?? null;
}

function DropZone({ icon: Icon, title, hint, accept, busy, onFile }: { icon: typeof Mail; title: string; hint: string; accept: string; busy: boolean; onFile: (f: File) => void }) {
  const [over, setOver] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) onFile(f); }}
      className={`flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-10 text-center transition-colors ${over ? 'border-brand bg-brand/5' : 'border-border hover:border-slate-600'}`}
    >
      <motion.div animate={over ? { scale: 1.15 } : { scale: 1 }}><Icon size={34} className="text-slate-500" strokeWidth={1.5} /></motion.div>
      <p className="text-sm text-slate-300">{title}</p>
      <p className="text-xs text-slate-600">{hint}</p>
      <Button type="button" onClick={() => ref.current?.click()} isLoading={busy} className="flex items-center gap-1.5"><Upload size={14} /> Choose File</Button>
      <input ref={ref} type="file" accept={accept} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
    </div>
  );
}

export function AnalysisCenterPage() {
  const [activeTab, setActiveTab] = useState<ScanTab>('email');
  const [pastedText, setPastedText] = useState('');
  const [indicator, setIndicator] = useState('');
  const [result, setResult] = useState<AnyResult | null>(null);
  const [qrBusy, setQrBusy] = useState(false);

  const scanText = useScanText();
  const scanEml = useScanEml();
  const lookup = useThreatLookup();
  const attachment = useAttachmentScan();
  const emailBusy = scanText.isPending || scanEml.isPending;

  function fail(err: unknown, fallback: string) {
    toast.error(extractErrorMessage(err) ?? fallback);
  }

  async function handleTextScan() {
    if (!pastedText.trim()) return toast.error('Please paste email content first');
    try {
      setResult({ kind: 'email', data: await scanText.mutateAsync(pastedText) });
    } catch (err) {
      fail(err, 'Scan failed');
    }
  }

  async function handleEml(file: File) {
    if (!file.name.toLowerCase().endsWith('.eml') && file.type !== 'text/plain') return toast.error('Please upload a .eml file');
    try {
      setResult({ kind: 'email', data: await scanEml.mutateAsync(file) });
    } catch (err) {
      fail(err, 'Scan failed');
    }
  }

  async function handleLookup() {
    if (!indicator.trim()) return toast.error(activeTab === 'url' ? 'Enter a URL' : 'Enter a domain');
    try {
      setResult({ kind: 'indicator', data: await lookup.mutateAsync(indicator.trim()) });
    } catch (err) {
      fail(err, 'Lookup failed');
    }
  }

  async function handleQr(file: File) {
    if (!file.type.startsWith('image/')) return toast.error('Upload an image (PNG, JPG, screenshot)');
    setQrBusy(true);
    try {
      const text = await decodeQr(file);
      if (!text) {
        toast.error('No QR code found in that image');
        return;
      }
      toast.success('QR code decoded');
      try {
        const report = await lookup.mutateAsync(text);
        setResult({ kind: 'indicator', data: report, qrText: text });
      } catch {
        toast(`QR contains text, not a link: "${text.slice(0, 80)}"`, { icon: 'ℹ️' });
      }
    } catch (err) {
      fail(err, 'Could not read the image');
    } finally {
      setQrBusy(false);
    }
  }

  async function handleAttachment(file: File) {
    try {
      setResult({ kind: 'file', data: await attachment.mutateAsync(file) });
    } catch (err) {
      fail(err, 'Analysis failed');
    }
  }

  function reset() {
    setResult(null);
    setPastedText('');
    setIndicator('');
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-display text-xl font-semibold text-slate-100">Analysis Center</h1>
        <p className="text-sm text-slate-500">Scan and analyze Emails, URLs, Domains, QR Codes &amp; Attachments</p>
      </div>

      <div className="flex flex-wrap gap-1 rounded-lg border border-border bg-surface-raised p-1">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => { setActiveTab(tab.id); setResult(null); }}
            className={`relative flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors ${activeTab === tab.id ? 'font-medium text-brand' : 'text-slate-400 hover:text-slate-200'}`}
          >
            {activeTab === tab.id && <motion.span layoutId="analysis-tab" className="absolute inset-0 rounded-md bg-brand/15" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
            <tab.icon size={15} className="relative" />
            <span className="relative">{tab.label}</span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {result ? (
          <motion.div key="result" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-3">
            {result.kind === 'email' && <ScanResultPanel result={result.data} onRescan={reset} />}
            {result.kind !== 'email' && (
              <>
                <div className="flex items-center justify-between">
                  {result.kind === 'indicator' && result.qrText ? (
                    <p className="text-sm text-slate-400">QR code points to: <span className="break-all font-mono text-slate-200">{result.qrText}</span></p>
                  ) : <span />}
                  <button type="button" onClick={reset} className="rounded-md border border-border px-3 py-1.5 text-xs text-slate-300 hover:border-slate-600">New analysis</button>
                </div>
                {result.kind === 'indicator' ? <ThreatReportPanel report={result.data} /> : <AttachmentReportPanel report={result.data} />}
              </>
            )}
          </motion.div>
        ) : (
          <motion.div key={activeTab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            {activeTab === 'email' && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Card>
                  <h2 className="mb-3 text-sm font-medium text-slate-300">How it works</h2>
                  <ul className="mb-4 space-y-1.5 text-sm text-slate-400">
                    {['Trained AI model scores the content (99% test accuracy)', 'Every link is checked with live threat intelligence', 'SPF / DKIM / DMARC and sender-domain records verified', 'Display-name and look-alike domain spoofing detected', 'Explainable risk score & downloadable PDF report'].map((t) => (
                      <li key={t} className="flex items-center gap-2"><span className="text-brand">✓</span> {t}</li>
                    ))}
                  </ul>
                  <DropZone icon={Mail} title="Drag & drop your .eml file here" hint="Export from Gmail: ⋮ → Download message · Outlook: File → Save as" accept=".eml,text/plain" busy={scanEml.isPending} onFile={handleEml} />
                </Card>
                <Card>
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-medium text-slate-300">Paste Email Content</h2>
                    <FileText size={16} className="text-slate-600" />
                  </div>
                  <textarea value={pastedText} onChange={(e) => setPastedText(e.target.value)} placeholder={'Subject: ...\nFrom: ...\n\nPaste the email body here...'} rows={12} className="w-full resize-none rounded-lg border border-border bg-surface px-3 py-2 text-sm text-slate-300 outline-none placeholder:text-slate-600 focus:border-brand" />
                  <Button type="button" onClick={handleTextScan} isLoading={emailBusy} className="mt-3 flex w-full items-center justify-center gap-2"><ScanLine size={15} /> Analyze Email</Button>
                </Card>
              </div>
            )}

            {(activeTab === 'url' || activeTab === 'domain') && (
              <Card>
                <h2 className="mb-1 text-sm font-medium text-slate-300">{activeTab === 'url' ? 'Check a URL before you open it' : 'Check a domain or sender address'}</h2>
                <p className="mb-4 text-xs text-slate-500">
                  {activeTab === 'url'
                    ? 'Detects IP-based hosts, look-alike brands, high-abuse TLDs, URL shorteners, credential paths, newly registered domains and more.'
                    : 'Checks DNS, SPF and DMARC records, registration age (RDAP), typosquatting and brand impersonation. You can also enter an email address.'}
                </p>
                <form className="flex flex-col gap-3 md:flex-row" onSubmit={(e) => { e.preventDefault(); handleLookup(); }}>
                  <input value={indicator} onChange={(e) => setIndicator(e.target.value)} placeholder={activeTab === 'url' ? 'https://example.com/login' : 'example.com or name@example.com'} className="flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-slate-200 outline-none placeholder:text-slate-600 focus:border-brand" />
                  <Button type="submit" isLoading={lookup.isPending} className="flex items-center justify-center gap-2"><Radar size={15} /> Analyze</Button>
                </form>
                {lookup.isPending && <p className="mt-4 flex items-center gap-2 text-sm text-slate-400"><Loader2 size={14} className="animate-spin text-brand" /> Querying DNS, RDAP and reputation sources...</p>}
              </Card>
            )}

            {activeTab === 'qrcode' && (
              <Card>
                <h2 className="mb-1 text-sm font-medium text-slate-300">Scan a QR code safely (anti-quishing)</h2>
                <p className="mb-4 text-xs text-slate-500">The image is decoded locally in your browser — the hidden link is then checked with threat intelligence before you ever open it.</p>
                <DropZone icon={QrCode} title="Drop a QR code image or screenshot" hint="PNG, JPG, WEBP — the image never leaves your browser" accept="image/*" busy={qrBusy || lookup.isPending} onFile={handleQr} />
              </Card>
            )}

            {activeTab === 'attachment' && (
              <Card>
                <h2 className="mb-1 text-sm font-medium text-slate-300">Static attachment analysis</h2>
                <p className="mb-4 text-xs text-slate-500">Identifies the real file type from its bytes, disguised executables, double extensions, macros, embedded scripts and login forms, and computes SHA-256/MD5 hashes. Files are analysed in memory and never stored.</p>
                <DropZone icon={Paperclip} title="Drop any attachment here" hint="Max 15 MB · PDF, Office, archives, HTML, executables..." accept="*/*" busy={attachment.isPending} onFile={handleAttachment} />
              </Card>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
