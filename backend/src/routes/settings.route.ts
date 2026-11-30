import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { asyncHandler } from '../utils/async-handler';
import { ValidationError, UnauthorizedError } from '../utils/errors';
import { NotFoundError } from '../utils/app-error';
import { UserModel } from '../models/user.model';
import { ScanModel } from '../models/scan.model';
import { ThreatLookupModel } from '../models/threat-lookup.model';
import { QuizAttemptModel } from '../models/quiz-attempt.model';
import { AssistantMessageModel } from '../models/assistant-message.model';
import { RefreshTokenModel } from '../models/refresh-token.model';
import { refreshTokenRepository } from '../repositories/refresh-token.repository';
import { passwordService } from '../services/password.service';
import { clearRefreshTokenCookie } from '../utils/cookies';

const router = Router();
router.use(authenticate);

const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

async function loadUser(id: string, withPassword = false) {
  const query = UserModel.findById(id);
  if (withPassword) query.select('+passwordHash');
  const user = await query.exec();
  if (!user) throw new NotFoundError('User not found');
  return user;
}

function serialize(user: Awaited<ReturnType<typeof loadUser>>) {
  const p: Partial<NonNullable<typeof user.preferences>> = user.preferences ?? {};
  return {
    profile: {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: (user as unknown as { createdAt: Date }).createdAt
    },
    preferences: {
      emailAlerts: p.emailAlerts ?? true,
      weeklyDigest: p.weeklyDigest ?? false,
      extensionAutoScan: p.extensionAutoScan ?? true,
      showAiSignals: p.showAiSignals ?? true,
      highRiskThreshold: p.highRiskThreshold ?? 70
    }
  };
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const user = await loadUser(req.user!.sub);
    const [scans, lookups, quizzes] = await Promise.all([
      ScanModel.countDocuments({ userId: user._id }),
      ThreatLookupModel.countDocuments({ userId: user._id }),
      QuizAttemptModel.countDocuments({ userId: user._id })
    ]);
    res.json({ success: true, data: { ...serialize(user), usage: { scans, lookups, quizzes } } });
  })
);

router.patch(
  '/profile',
  asyncHandler(async (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    if (name.length < 2 || name.length > 100) throw new ValidationError('Name must be 2-100 characters');
    const user = await loadUser(req.user!.sub);
    user.name = name;
    await user.save();
    res.json({ success: true, data: serialize(user) });
  })
);

router.patch(
  '/preferences',
  asyncHandler(async (req, res) => {
    const user = await loadUser(req.user!.sub);
    const body = req.body ?? {};
    const prefs = user.preferences ?? ({} as NonNullable<typeof user.preferences>);
    for (const key of ['emailAlerts', 'weeklyDigest', 'extensionAutoScan', 'showAiSignals'] as const) {
      if (key in body) {
        if (typeof body[key] !== 'boolean') throw new ValidationError(`${key} must be true or false`);
        prefs[key] = body[key];
      }
    }
    if ('highRiskThreshold' in body) {
      const t = Number(body.highRiskThreshold);
      if (!Number.isFinite(t) || t < 40 || t > 95) throw new ValidationError('High-risk threshold must be between 40 and 95');
      prefs.highRiskThreshold = Math.round(t);
    }
    user.preferences = prefs;
    await user.save();
    res.json({ success: true, data: serialize(user) });
  })
);

router.post(
  '/password',
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body ?? {};
    if (typeof newPassword !== 'string' || !PASSWORD_RE.test(newPassword)) {
      throw new ValidationError('New password must be at least 8 characters with a letter and a number');
    }
    const user = await loadUser(req.user!.sub, true);
    if (typeof currentPassword !== 'string' || !(await passwordService.verify(currentPassword, user.passwordHash))) {
      throw new UnauthorizedError('Current password is incorrect');
    }
    user.passwordHash = await passwordService.hash(newPassword);
    await user.save();
    // Sign out every other device; this session keeps its short-lived access token.
    await refreshTokenRepository.revokeAllForUser(String(user._id));
    res.json({ success: true, data: { changed: true, otherSessionsRevoked: true } });
  })
);

router.delete(
  '/scans',
  asyncHandler(async (req, res) => {
    const [scans, lookups] = await Promise.all([
      ScanModel.deleteMany({ userId: req.user!.sub }),
      ThreatLookupModel.deleteMany({ userId: req.user!.sub })
    ]);
    res.json({ success: true, data: { scansDeleted: scans.deletedCount, lookupsDeleted: lookups.deletedCount } });
  })
);

router.post(
  '/delete-account',
  asyncHandler(async (req, res) => {
    const user = await loadUser(req.user!.sub, true);
    const { password } = req.body ?? {};
    if (typeof password !== 'string' || !(await passwordService.verify(password, user.passwordHash))) {
      throw new UnauthorizedError('Password is incorrect');
    }
    const userId = user._id;
    await Promise.all([
      ScanModel.deleteMany({ userId }),
      ThreatLookupModel.deleteMany({ userId }),
      QuizAttemptModel.deleteMany({ userId }),
      AssistantMessageModel.deleteMany({ userId }),
      RefreshTokenModel.deleteMany({ userId })
    ]);
    await UserModel.deleteOne({ _id: userId });
    clearRefreshTokenCookie(res);
    res.json({ success: true, data: { deleted: true } });
  })
);

export default router;
