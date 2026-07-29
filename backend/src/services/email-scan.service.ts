import { parseEml, parsePastedText, type ParsedEmail } from './email-parser.service';
import { aiServiceClient } from '../ai/ai-service.client';
import { computeVerdict } from './risk-scoring.service';
import { scanRepository } from '../repositories/scan.repository';
import { AppError } from '../utils/app-error';
import type { ScanDocument } from '../models/scan.model';

export interface SubmitEmailTextInput {
  userId: string;
  text: string;
}

export interface SubmitEmlFileInput {
  userId: string;
  fileBuffer: Buffer;
}

export interface ScanResult {
  scanId: string;
  prediction: string;
  confidence: number;
  riskScore: number;
  verdict: string;
  emailMetadata: {
    subject: string;
    sender: string;
    recipient: string;
    date: string;
    hasAttachments: boolean;
    urlCount: number;
  };
  riskIndicators: Array<{ label: string; severity: string; explanation: string }>;
  modelVersion: string;
  createdAt: string;
}

function toScanResult(doc: ScanDocument): ScanResult {
  const meta = doc.emailMetadata as {
    subject: string;
    sender: string;
    recipient: string;
    date: string;
    hasAttachments: boolean;
    urlCount: number;
  } | null;

  return {
    scanId: doc.id as string,
    prediction: doc.prediction,
    confidence: doc.confidence,
    riskScore: doc.riskScore,
    verdict: doc.prediction,
    emailMetadata: meta ?? { subject: '', sender: '', recipient: '', date: '', hasAttachments: false, urlCount: 0 },
    riskIndicators: (doc.riskIndicators as Array<{ label: string; severity: string; explanation: string }>) ?? [],
    modelVersion: doc.modelVersion,
    createdAt: (doc.createdAt as Date).toISOString()
  };
}

async function runPipeline(userId: string, parsed: ParsedEmail): Promise<ScanResult> {
  // Stage 4 — AI Classification (EMAIL-BE-01: parsing precedes AI)
  let aiResult;
  try {
    aiResult = await aiServiceClient.predict({
      subject: parsed.subject,
      body: parsed.body,
      sender: parsed.sender
    });
  } catch {
    throw new AppError(
      'The AI analysis service is currently unavailable. Please try again shortly.',
      503,
      'AI_SERVICE_UNAVAILABLE'
    );
  }

  // Stage 5 — Risk Scoring (EMAIL-BE-02: AI + technical indicators combined)
  const { verdict, riskScore, confidence } = computeVerdict(aiResult);

  // Stage 6 — Persistence (EMAIL-BE-03)
  const doc = await scanRepository.create({
    userId,
    scanType: 'email',
    inputText: `${parsed.subject}\n\n${parsed.body}`.slice(0, 5000),
    emailMetadata: {
      subject: parsed.subject,
      sender: parsed.sender,
      recipient: parsed.recipient,
      date: parsed.date,
      hasAttachments: parsed.hasAttachments,
      urlCount: parsed.urlCount
    },
    prediction: verdict,
    confidence,
    riskScore,
    riskIndicators: aiResult.indicators,
    modelVersion: aiResult.model_version
  });

  return toScanResult(doc);
}

export const emailScanService = {
  async scanText(input: SubmitEmailTextInput): Promise<ScanResult> {
    const parsed = parsePastedText(input.text);
    return runPipeline(input.userId, parsed);
  },

  async scanEml(input: SubmitEmlFileInput): Promise<ScanResult> {
    const parsed = await parseEml(input.fileBuffer);
    return runPipeline(input.userId, parsed);
  },

  async getHistory(userId: string, page: number, limit: number) {
    const { scans, total } = await scanRepository.findByUser(userId, { page, limit });
    return {
      scans: scans.map(toScanResult),
      total,
      page,
      totalPages: Math.ceil(total / limit)
    };
  },

  async getScanById(scanId: string, userId: string): Promise<ScanResult> {
    const doc = await scanRepository.findById(scanId);
    if (!doc) {
      throw new AppError('Scan not found', 404, 'SCAN_NOT_FOUND');
    }
    if ((doc.userId as unknown as string).toString() !== userId) {
      throw new AppError('You do not have access to this scan', 403, 'FORBIDDEN');
    }
    return toScanResult(doc);
  },

  async getDashboardStats(userId: string) {
    return scanRepository.getDashboardStats(userId);
  }
};
