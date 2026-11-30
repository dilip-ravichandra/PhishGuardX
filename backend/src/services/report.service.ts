import mongoose from 'mongoose';
import PDFDocument from 'pdfkit';
import { ScanModel } from '../models/scan.model';
import { ThreatLookupModel } from '../models/threat-lookup.model';
import { QuizAttemptModel } from '../models/quiz-attempt.model';
import { aiServiceClient } from '../ai/ai-service.client';

export interface ReportSummary {
  rangeDays: number;
  generatedAt: string;
  totals: { total: number; phishing: number; suspicious: number; legitimate: number; avgRisk: number; detectionRate: number };
  series: Array<{ date: string; phishing: number; suspicious: number; legitimate: number }>;
  topIndicators: Array<{ label: string; count: number }>;
  topSenderDomains: Array<{ domain: string; count: number; avgRisk: number }>;
  riskBuckets: Array<{ bucket: string; count: number }>;
  threatLookups: { total: number; malicious: number; suspicious: number; clean: number };
  training: { attempts: number; average: number; best: number };
  model: { active: string; accuracy: number | null; f1: number | null; rocAuc: number | null; trainedOn: string | null };
}

async function modelInfo(): Promise<ReportSummary['model']> {
  try {
    const data = await aiServiceClient.modelInfo();
    const report = data.training_report as { dataset?: string; test_metrics?: { accuracy: number; f1: number; roc_auc: number } } | null;
    const m = report?.test_metrics;
    return {
      active: data.active_model,
      accuracy: m?.accuracy ?? null,
      f1: m?.f1 ?? null,
      rocAuc: m?.roc_auc ?? null,
      trainedOn: report?.dataset ?? null
    };
  } catch {
    return { active: 'unavailable', accuracy: null, f1: null, rocAuc: null, trainedOn: null };
  }
}

export async function buildSummary(userId: string, rangeDays: number): Promise<ReportSummary> {
  const uid = new mongoose.Types.ObjectId(userId);
  const since = new Date(Date.now() - rangeDays * 86_400_000);
  since.setHours(0, 0, 0, 0);
  const match = { userId: uid, createdAt: { $gte: since } };

  const [byVerdict, daily, indicators, senders, buckets, lookups, quiz, model] = await Promise.all([
    ScanModel.aggregate([{ $match: match }, { $group: { _id: '$prediction', count: { $sum: 1 }, risk: { $sum: '$riskScore' } } }]),
    ScanModel.aggregate([
      { $match: match },
      { $group: { _id: { d: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, v: '$prediction' }, count: { $sum: 1 } } }
    ]),
    ScanModel.aggregate([
      { $match: match },
      { $unwind: '$riskIndicators' },
      { $group: { _id: '$riskIndicators.label', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 8 }
    ]),
    ScanModel.aggregate([
      { $match: { ...match, prediction: { $in: ['phishing', 'suspicious'] }, 'emailMetadata.sender': { $regex: '@' } } },
      {
        $project: {
          riskScore: 1,
          domain: { $toLower: { $arrayElemAt: [{ $split: [{ $arrayElemAt: [{ $split: ['$emailMetadata.sender', '@'] }, 1] }, '>'] }, 0] } }
        }
      },
      { $group: { _id: '$domain', count: { $sum: 1 }, avgRisk: { $avg: '$riskScore' } } },
      { $sort: { count: -1 } },
      { $limit: 6 }
    ]),
    ScanModel.aggregate([
      { $match: match },
      { $bucket: { groupBy: '$riskScore', boundaries: [0, 20, 40, 60, 80, 101], default: 'other', output: { count: { $sum: 1 } } } }
    ]),
    ThreatLookupModel.aggregate([{ $match: { userId: uid } }, { $group: { _id: '$verdict', count: { $sum: 1 } } }]),
    QuizAttemptModel.find({ userId: uid }).select('scorePercent').lean(),
    modelInfo()
  ]);

  const totals = { total: 0, phishing: 0, suspicious: 0, legitimate: 0, avgRisk: 0, detectionRate: 0 };
  let riskSum = 0;
  for (const v of byVerdict as Array<{ _id: 'phishing' | 'suspicious' | 'legitimate'; count: number; risk: number }>) {
    totals[v._id] = v.count;
    totals.total += v.count;
    riskSum += v.risk;
  }
  totals.avgRisk = totals.total ? Math.round(riskSum / totals.total) : 0;
  totals.detectionRate = totals.total ? Math.round(((totals.phishing + totals.suspicious) / totals.total) * 100) : 0;

  const series: ReportSummary['series'] = [];
  for (let i = rangeDays - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    series.push({ date: d, phishing: 0, suspicious: 0, legitimate: 0 });
  }
  for (const row of daily as Array<{ _id: { d: string; v: 'phishing' | 'suspicious' | 'legitimate' }; count: number }>) {
    const point = series.find((s) => s.date === row._id.d);
    if (point) point[row._id.v] = row.count;
  }

  const bucketLabels: Record<string, string> = { '0': '0-19', '20': '20-39', '40': '40-59', '60': '60-79', '80': '80-100' };
  const lookupCounts = { total: 0, malicious: 0, suspicious: 0, clean: 0 };
  for (const l of lookups as Array<{ _id: 'malicious' | 'suspicious' | 'clean'; count: number }>) {
    lookupCounts[l._id] = l.count;
    lookupCounts.total += l.count;
  }
  const scores = quiz.map((q) => q.scorePercent);

  return {
    rangeDays,
    generatedAt: new Date().toISOString(),
    totals,
    series,
    topIndicators: (indicators as Array<{ _id: string; count: number }>).map((i) => ({ label: i._id, count: i.count })),
    topSenderDomains: (senders as Array<{ _id: string; count: number; avgRisk: number }>)
      .filter((s) => s._id)
      .map((s) => ({ domain: s._id, count: s.count, avgRisk: Math.round(s.avgRisk) })),
    riskBuckets: ['0', '20', '40', '60', '80'].map((b) => ({
      bucket: bucketLabels[b],
      count: (buckets as Array<{ _id: number | string; count: number }>).find((x) => String(x._id) === b)?.count ?? 0
    })),
    threatLookups: lookupCounts,
    training: {
      attempts: scores.length,
      average: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
      best: scores.length ? Math.max(...scores) : 0
    },
    model
  };
}

function csvCell(value: unknown): string {
  let s = String(value ?? '');
  // Neutralise spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export async function buildCsv(userId: string): Promise<string> {
  const scans = await ScanModel.find({ userId }).sort({ createdAt: -1 }).limit(5000).lean();
  const header = ['Date', 'Subject', 'Sender', 'Verdict', 'Risk Score', 'Confidence', 'URLs', 'Indicators', 'Model'];
  const rows = scans.map((s) => [
    new Date(s.createdAt as Date).toISOString(),
    s.emailMetadata?.subject,
    s.emailMetadata?.sender,
    s.prediction,
    s.riskScore,
    Math.round((s.confidence ?? 0) * 100) + '%',
    s.emailMetadata?.urlCount ?? 0,
    (s.riskIndicators ?? []).map((i) => i.label).join('; '),
    s.modelVersion
  ]);
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
}

const COLORS = { brand: '#16a34a', text: '#0f172a', muted: '#64748b', phishing: '#dc2626', suspicious: '#d97706', legitimate: '#16a34a' };

function pdfHeader(doc: PDFKit.PDFDocument, title: string, subtitle: string) {
  doc.rect(0, 0, doc.page.width, 70).fill('#0a0d0b');
  doc.fillColor('#22c55e').fontSize(18).font('Helvetica-Bold').text('PHISHGUARD X', 50, 22);
  doc.fillColor('#e2e8f0').fontSize(10).font('Helvetica').text(title, 50, 44);
  doc.fillColor(COLORS.muted).fontSize(9).text(subtitle, 50, 90);
  doc.moveDown(1.5);
}

function section(doc: PDFKit.PDFDocument, title: string) {
  doc.moveDown(0.8);
  doc.fillColor(COLORS.brand).fontSize(12).font('Helvetica-Bold').text(title);
  doc.moveTo(50, doc.y + 2).lineTo(doc.page.width - 50, doc.y + 2).strokeColor('#e2e8f0').stroke();
  doc.moveDown(0.5);
  doc.font('Helvetica').fontSize(10).fillColor(COLORS.text);
}

/** Starts buffering the PDF stream. Call doc.end() after drawing, then await the promise. */
function collect(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
}

export async function buildSummaryPdf(userId: string, userName: string, rangeDays: number): Promise<Buffer> {
  const s = await buildSummary(userId, rangeDays);
  const recent = await ScanModel.find({ userId, prediction: { $in: ['phishing', 'suspicious'] } })
    .sort({ createdAt: -1 })
    .limit(10)
    .lean();
  const doc = new PDFDocument({ margin: 50, size: 'A4' });
  const done = collect(doc);

  pdfHeader(doc, `Security Report - last ${rangeDays} days`, `Prepared for ${userName} on ${new Date().toLocaleString()}`);

  section(doc, 'Summary');
  const t = s.totals;
  doc.text(`Emails scanned: ${t.total}`);
  doc.fillColor(COLORS.phishing).text(`Phishing: ${t.phishing}`, { continued: true }).fillColor(COLORS.muted).text('   |   ', { continued: true });
  doc.fillColor(COLORS.suspicious).text(`Suspicious: ${t.suspicious}`, { continued: true }).fillColor(COLORS.muted).text('   |   ', { continued: true });
  doc.fillColor(COLORS.legitimate).text(`Safe: ${t.legitimate}`);
  doc.fillColor(COLORS.text).text(`Average risk score: ${t.avgRisk}/100    Threat detection rate: ${t.detectionRate}%`);
  doc.text(`Threat-intel lookups: ${s.threatLookups.total} (${s.threatLookups.malicious} malicious)`);
  doc.text(`Awareness training: ${s.training.attempts} quiz attempt(s), best score ${s.training.best}%`);

  section(doc, 'Detection model');
  doc.text(`Active model: ${s.model.active}`);
  if (s.model.accuracy != null) {
    doc.text(`Held-out accuracy ${(s.model.accuracy * 100).toFixed(2)}%  |  F1 ${s.model.f1}  |  ROC-AUC ${s.model.rocAuc}`);
    doc.fillColor(COLORS.muted).text(`Trained on: ${s.model.trainedOn}`).fillColor(COLORS.text);
  }

  section(doc, 'Most frequent risk indicators');
  if (s.topIndicators.length === 0) doc.fillColor(COLORS.muted).text('No indicators recorded in this period.').fillColor(COLORS.text);
  s.topIndicators.forEach((i, n) => doc.text(`${n + 1}. ${i.label} - ${i.count} occurrence(s)`));

  section(doc, 'Riskiest sender domains');
  if (s.topSenderDomains.length === 0) doc.fillColor(COLORS.muted).text('No risky senders recorded.').fillColor(COLORS.text);
  s.topSenderDomains.forEach((d) => doc.text(`${d.domain} - ${d.count} email(s), avg risk ${d.avgRisk}`));

  section(doc, 'Recent high-risk emails');
  if (recent.length === 0) doc.fillColor(COLORS.muted).text('None - nice work.').fillColor(COLORS.text);
  for (const r of recent) {
    const color = r.prediction === 'phishing' ? COLORS.phishing : COLORS.suspicious;
    doc.fillColor(color).font('Helvetica-Bold').text(`[${r.prediction.toUpperCase()} ${r.riskScore}] `, { continued: true });
    doc.fillColor(COLORS.text).font('Helvetica').text(`${r.emailMetadata?.subject || '(no subject)'} - ${r.emailMetadata?.sender || 'unknown sender'}`);
  }

  doc.end();
  return done;
}

export async function buildScanPdf(userId: string, scanId: string): Promise<Buffer | null> {
  if (!mongoose.isValidObjectId(scanId)) return null;
  const scan = await ScanModel.findOne({ _id: scanId, userId }).lean();
  if (!scan) return null;
  const doc = new PDFDocument({ margin: 50, size: 'A4' });
  const done = collect(doc);
  pdfHeader(doc, 'Email Scan Report', `Scan ${scanId} - ${new Date(scan.createdAt as Date).toLocaleString()}`);

  const color = scan.prediction === 'phishing' ? COLORS.phishing : scan.prediction === 'suspicious' ? COLORS.suspicious : COLORS.legitimate;
  section(doc, 'Verdict');
  doc.fillColor(color).fontSize(16).font('Helvetica-Bold').text(`${scan.prediction.toUpperCase()}  -  risk ${scan.riskScore}/100`);
  doc.fontSize(10).font('Helvetica').fillColor(COLORS.text).text(`Confidence ${Math.round(scan.confidence * 100)}%   |   Model ${scan.modelVersion}`);

  section(doc, 'Email details');
  const m = scan.emailMetadata;
  doc.text(`Subject: ${m?.subject || '-'}`);
  doc.text(`Sender: ${m?.sender || '-'}`);
  doc.text(`Recipient: ${m?.recipient || '-'}`);
  doc.text(`Links found: ${m?.urlCount ?? 0}    Attachments: ${m?.hasAttachments ? 'yes' : 'no'}`);

  section(doc, `Risk indicators (${scan.riskIndicators?.length ?? 0})`);
  for (const i of scan.riskIndicators ?? []) {
    const c = i.severity === 'high' ? COLORS.phishing : i.severity === 'medium' ? COLORS.suspicious : COLORS.muted;
    doc.fillColor(c).font('Helvetica-Bold').text(`${i.severity.toUpperCase()}  ${i.label}`);
    doc.fillColor(COLORS.muted).font('Helvetica').text(i.explanation, { indent: 12 });
  }

  const tech = scan.technicalAnalysis as
    | { authentication?: { spf: string; dkim: string; dmarc: string; source: string }; senderDomainRecords?: { spf: string | null; dmarc: string | null } | null; links?: Array<{ url: string; verdict: string; score: number }> }
    | null;
  if (tech) {
    section(doc, 'Technical analysis');
    doc.fillColor(COLORS.text);
    if (tech.authentication) doc.text(`SPF: ${tech.authentication.spf}   DKIM: ${tech.authentication.dkim}   DMARC: ${tech.authentication.dmarc}   (source: ${tech.authentication.source})`);
    if (tech.senderDomainRecords) {
      doc.text(`Sender domain SPF record: ${tech.senderDomainRecords.spf ?? 'none'}`);
      doc.text(`Sender domain DMARC record: ${tech.senderDomainRecords.dmarc ?? 'none'}`);
    }
    for (const l of tech.links ?? []) doc.text(`Link [${l.verdict} ${l.score}] ${l.url}`);
  }

  doc.end();
  return done;
}
