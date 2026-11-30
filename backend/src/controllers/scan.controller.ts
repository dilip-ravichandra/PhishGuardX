import type { Request, Response, NextFunction } from 'express';
import { emailScanService } from '../services/email-scan.service';
import { ValidationError } from '../utils/errors';
import type { ApiResponse } from '../types/api-response';

export const scanController = {
  async scanText(req: Request, res: Response<ApiResponse<unknown>>, next: NextFunction) {
    try {
      const result = await emailScanService.scanText({
        userId: req.user!.sub,
        text: req.body.text as string
      });
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  },

  async scanEml(req: Request, res: Response<ApiResponse<unknown>>, next: NextFunction) {
    try {
      if (!req.file) {
        throw new ValidationError('No .eml file was uploaded');
      }
      const result = await emailScanService.scanEml({
        userId: req.user!.sub,
        fileBuffer: req.file.buffer
      });
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  },

  async getScanHistory(req: Request, res: Response<ApiResponse<unknown>>, next: NextFunction) {
    try {
      const page = Math.max(1, Number(req.query.page ?? 1));
      const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 10)));
      const result = await emailScanService.getHistory(req.user!.sub, page, limit, {
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        verdict: typeof req.query.verdict === 'string' ? req.query.verdict : undefined
      });
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  },

  async getScanById(req: Request, res: Response<ApiResponse<unknown>>, next: NextFunction) {
    try {
      const result = await emailScanService.getScanById(req.params.id, req.user!.sub);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  },

  async getDashboardStats(req: Request, res: Response<ApiResponse<unknown>>, next: NextFunction) {
    try {
      const stats = await emailScanService.getDashboardStats(req.user!.sub);
      res.status(200).json({ success: true, data: stats });
    } catch (error) {
      next(error);
    }
  }
};
