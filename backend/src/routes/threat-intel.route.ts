import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../middleware/authenticate';
import { asyncHandler } from '../utils/async-handler';
import { ValidationError } from '../utils/errors';
import { analyzeIndicator } from '../services/threat-intel.service';
import { analyzeAttachment } from '../services/attachment-analysis.service';
import { ThreatLookupModel } from '../models/threat-lookup.model';

const router = Router();
router.use(authenticate);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } }).single('file');

/** POST /threat-intel/lookup { indicator } - URL, domain, IP or email address */
router.post(
  '/lookup',
  asyncHandler(async (req, res) => {
    const indicator = String(req.body?.indicator ?? '').slice(0, 2048);
    const report = await analyzeIndicator(indicator);
    await ThreatLookupModel.create({
      userId: req.user!.sub,
      kind: 'indicator',
      indicator: report.indicator,
      indicatorType: report.type,
      score: report.score,
      verdict: report.verdict,
      report
    });
    res.json({ success: true, data: report });
  })
);

/** POST /threat-intel/file (multipart "file") - static attachment analysis */
router.post(
  '/file',
  upload,
  asyncHandler(async (req, res) => {
    if (!req.file) throw new ValidationError('No file was uploaded');
    const report = await analyzeAttachment(req.file.originalname, req.file.buffer);
    await ThreatLookupModel.create({
      userId: req.user!.sub,
      kind: 'file',
      indicator: report.fileName,
      indicatorType: 'file',
      score: report.score,
      verdict: report.verdict,
      report
    });
    res.json({ success: true, data: report });
  })
);

/** GET /threat-intel/history - recent lookups + aggregate counts */
router.get(
  '/history',
  asyncHandler(async (req, res) => {
    const [items, agg] = await Promise.all([
      ThreatLookupModel.find({ userId: req.user!.sub }).sort({ createdAt: -1 }).limit(25).lean(),
      ThreatLookupModel.aggregate([
        { $match: { userId: new (await import('mongoose')).default.Types.ObjectId(req.user!.sub) } },
        { $group: { _id: '$verdict', count: { $sum: 1 } } }
      ])
    ]);
    const counts = { malicious: 0, suspicious: 0, clean: 0, total: 0 };
    for (const a of agg as Array<{ _id: keyof typeof counts; count: number }>) {
      counts[a._id] = a.count;
      counts.total += a.count;
    }
    res.json({
      success: true,
      data: {
        counts,
        items: items.map((i) => ({
          id: String(i._id),
          kind: i.kind,
          indicator: i.indicator,
          indicatorType: i.indicatorType,
          score: i.score,
          verdict: i.verdict,
          createdAt: i.createdAt
        }))
      }
    });
  })
);

/** GET /threat-intel/history/:id - full stored report */
router.get(
  '/history/:id',
  asyncHandler(async (req, res) => {
    const item = await ThreatLookupModel.findOne({ _id: req.params.id, userId: req.user!.sub }).lean();
    if (!item) throw new ValidationError('Lookup not found');
    res.json({ success: true, data: { kind: item.kind, report: item.report } });
  })
);

export default router;
