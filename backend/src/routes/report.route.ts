import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { asyncHandler } from '../utils/async-handler';
import { NotFoundError } from '../utils/app-error';
import { UserModel } from '../models/user.model';
import { buildCsv, buildScanPdf, buildSummary, buildSummaryPdf } from '../services/report.service';

const router = Router();
router.use(authenticate);

function rangeFrom(q: unknown): number {
  const n = Number(q ?? 30);
  return [7, 30, 90].includes(n) ? n : 30;
}

router.get(
  '/summary',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: await buildSummary(req.user!.sub, rangeFrom(req.query.days)) });
  })
);

router.get(
  '/export.csv',
  asyncHandler(async (req, res) => {
    const csv = await buildCsv(req.user!.sub);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="phishguardx-scans-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send('﻿' + csv);
  })
);

router.get(
  '/export.pdf',
  asyncHandler(async (req, res) => {
    const user = await UserModel.findById(req.user!.sub).lean();
    const days = rangeFrom(req.query.days);
    const pdf = await buildSummaryPdf(req.user!.sub, user?.name ?? 'PhishGuardX user', days);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="phishguardx-report-${days}d.pdf"`);
    res.send(pdf);
  })
);

router.get(
  '/scan/:id.pdf',
  asyncHandler(async (req, res) => {
    const pdf = await buildScanPdf(req.user!.sub, req.params.id);
    if (!pdf) throw new NotFoundError('Scan not found');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="phishguardx-scan-${req.params.id}.pdf"`);
    res.send(pdf);
  })
);

export default router;
