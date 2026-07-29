import { Router } from 'express';
import { scanController } from '../controllers/scan.controller';
import { authenticate } from '../middleware/authenticate';
import { scanTextValidators } from '../validators/scan.validator';
import { handleValidationErrors } from '../validators/auth.validator';
import { uploadEml } from '../uploads/eml-upload.middleware';

const router = Router();

// All scan routes require authentication
router.use(authenticate);

router.post('/email/text', scanTextValidators, handleValidationErrors, scanController.scanText);
router.post('/email/eml', uploadEml, scanController.scanEml);
router.get('/history', scanController.getScanHistory);
router.get('/stats', scanController.getDashboardStats);
router.get('/:id', scanController.getScanById);

export default router;
