import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { asyncHandler } from '../utils/async-handler';
import { ValidationError } from '../utils/errors';
import { TRAINING_BANK } from '../data/training-bank';
import { QuizAttemptModel } from '../models/quiz-attempt.model';

const router = Router();
router.use(authenticate);

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** GET /training/quiz?count=8 - random mix of phishing and legitimate samples (answers hidden). */
router.get(
  '/quiz',
  asyncHandler(async (req, res) => {
    const count = Math.min(TRAINING_BANK.length, Math.max(4, Number(req.query.count ?? 8)));
    const phishing = shuffle(TRAINING_BANK.filter((t) => t.isPhishing));
    const legit = shuffle(TRAINING_BANK.filter((t) => !t.isPhishing));
    const half = Math.ceil(count / 2);
    const picked = shuffle([...phishing.slice(0, half), ...legit.slice(0, count - half)]);
    res.json({
      success: true,
      data: {
        items: picked.map(({ id, from, subject, body, difficulty }) => ({ id, from, subject, body, difficulty }))
      }
    });
  })
);

/** POST /training/submit { answers: [{ id, answer: 'phishing'|'legitimate' }], durationSeconds } */
router.post(
  '/submit',
  asyncHandler(async (req, res) => {
    const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
    if (answers.length === 0 || answers.length > TRAINING_BANK.length) throw new ValidationError('Submit at least one answer');

    const results = answers.map((a: { id: string; answer: string }) => {
      const item = TRAINING_BANK.find((t) => t.id === a.id);
      if (!item || !['phishing', 'legitimate'].includes(a.answer)) throw new ValidationError('Invalid answer payload');
      const correct = (a.answer === 'phishing') === item.isPhishing;
      return {
        id: item.id,
        category: item.category,
        answer: a.answer,
        correctAnswer: item.isPhishing ? 'phishing' : 'legitimate',
        correct,
        signals: item.signals,
        explanation: item.explanation,
        subject: item.subject
      };
    });

    const correct = results.filter((r: { correct: boolean }) => r.correct).length;
    const scorePercent = Math.round((correct / results.length) * 100);
    await QuizAttemptModel.create({
      userId: req.user!.sub,
      total: results.length,
      correct,
      scorePercent,
      durationSeconds: Math.max(0, Math.min(36000, Number(req.body?.durationSeconds ?? 0))),
      answers: results.map((r: { id: string; category: string; answer: string; correct: boolean }) => ({
        itemId: r.id,
        category: r.category,
        answer: r.answer,
        correct: r.correct
      }))
    });

    res.json({ success: true, data: { total: results.length, correct, scorePercent, results } });
  })
);

/** GET /training/stats - progress over time + accuracy per category */
router.get(
  '/stats',
  asyncHandler(async (req, res) => {
    const attempts = await QuizAttemptModel.find({ userId: req.user!.sub }).sort({ createdAt: 1 }).lean();
    const byCategory: Record<string, { correct: number; total: number }> = {};
    for (const a of attempts) {
      for (const ans of a.answers ?? []) {
        const key = ans.category ?? 'other';
        byCategory[key] ??= { correct: 0, total: 0 };
        byCategory[key].total += 1;
        if (ans.correct) byCategory[key].correct += 1;
      }
    }
    const scores = attempts.map((a) => a.scorePercent);
    const average = scores.length ? Math.round(scores.reduce((s, v) => s + v, 0) / scores.length) : 0;
    const best = scores.length ? Math.max(...scores) : 0;
    const level = best >= 90 ? 'Phish Hunter' : best >= 75 ? 'Defender' : best >= 50 ? 'Apprentice' : 'Rookie';
    res.json({
      success: true,
      data: {
        attempts: attempts.length,
        average,
        best,
        level,
        history: attempts.slice(-20).map((a) => ({ date: a.createdAt, score: a.scorePercent })),
        categories: Object.entries(byCategory).map(([category, v]) => ({
          category,
          accuracy: Math.round((v.correct / v.total) * 100),
          answered: v.total
        }))
      }
    });
  })
);

export default router;
