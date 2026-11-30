import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { asyncHandler } from '../utils/async-handler';
import { ValidationError } from '../utils/errors';
import { answer } from '../services/assistant.service';
import { AssistantMessageModel } from '../models/assistant-message.model';

const router = Router();
router.use(authenticate);

router.get(
  '/history',
  asyncHandler(async (req, res) => {
    const messages = await AssistantMessageModel.find({ userId: req.user!.sub }).sort({ createdAt: -1 }).limit(60).lean();
    res.json({
      success: true,
      data: messages.reverse().map((m) => ({ id: String(m._id), role: m.role, content: m.content, meta: m.meta, createdAt: m.createdAt }))
    });
  })
);

router.post(
  '/chat',
  asyncHandler(async (req, res) => {
    const message = String(req.body?.message ?? '').trim();
    if (!message) throw new ValidationError('Message cannot be empty');
    if (message.length > 20000) throw new ValidationError('Message is too long (max 20,000 characters)');

    const result = await answer(req.user!.sub, message);
    await AssistantMessageModel.create({ userId: req.user!.sub, role: 'user', content: message.slice(0, 20000) });
    const saved = await AssistantMessageModel.create({
      userId: req.user!.sub,
      role: 'assistant',
      content: result.reply,
      meta: { suggestions: result.suggestions, card: result.card ?? null }
    });
    res.json({ success: true, data: { id: String(saved._id), ...result } });
  })
);

router.delete(
  '/history',
  asyncHandler(async (req, res) => {
    await AssistantMessageModel.deleteMany({ userId: req.user!.sub });
    res.json({ success: true, data: { cleared: true } });
  })
);

export default router;
