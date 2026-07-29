import { ScanModel, type ScanDocument, type Verdict } from '../models/scan.model';

export interface CreateScanInput {
  userId: string;
  scanType: string;
  inputText: string;
  emailMetadata?: {
    subject: string;
    sender: string;
    recipient: string;
    date: string;
    hasAttachments: boolean;
    urlCount: number;
  } | null;
  prediction: Verdict;
  confidence: number;
  riskScore: number;
  riskIndicators: Array<{ label: string; severity: string; explanation: string }>;
  modelVersion: string;
  technicalAnalysis?: unknown;
}

export const scanRepository = {
  async create(input: CreateScanInput): Promise<ScanDocument> {
    return ScanModel.create(input);
  },

  async findByUser(
    userId: string,
    options: { page: number; limit: number }
  ): Promise<{ scans: ScanDocument[]; total: number }> {
    const skip = (options.page - 1) * options.limit;
    const [scans, total] = await Promise.all([
      ScanModel.find({ userId }).sort({ createdAt: -1 }).skip(skip).limit(options.limit).exec(),
      ScanModel.countDocuments({ userId }).exec()
    ]);
    return { scans, total };
  },

  async findById(id: string): Promise<ScanDocument | null> {
    return ScanModel.findById(id).exec();
  },

  async getDashboardStats(userId: string): Promise<{
    total: number;
    phishing: number;
    suspicious: number;
    legitimate: number;
  }> {
    const stats = await ScanModel.aggregate([
      { $match: { userId: new (await import('mongoose')).default.Types.ObjectId(userId) } },
      { $group: { _id: '$prediction', count: { $sum: 1 } } }
    ]).exec();

    const result = { total: 0, phishing: 0, suspicious: 0, legitimate: 0 };
    for (const s of stats as Array<{ _id: string; count: number }>) {
      result[s._id as keyof typeof result] = s.count;
      result.total += s.count;
    }
    return result;
  }
};
