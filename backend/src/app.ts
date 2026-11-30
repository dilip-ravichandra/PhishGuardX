import express, { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { config } from './config/env';
import healthRoute from './routes/health.route';
import authRoute from './routes/auth.route';
import scanRoute from './routes/scan.route';
import threatIntelRoute from './routes/threat-intel.route';
import assistantRoute from './routes/assistant.route';
import trainingRoute from './routes/training.route';
import reportRoute from './routes/report.route';
import settingsRoute from './routes/settings.route';
import { errorHandler, notFoundHandler } from './middleware/error-handler';
import { apiLimiter, credentialLimiter, sessionLimiter } from './middleware/rate-limit';

export function createApp(): Express {
  const app = express();

  // Behind Vercel / Render / Nginx: use X-Forwarded-For for the real client IP (rate limiting)
  app.set('trust proxy', config.trustProxy);

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        // Same-origin requests, curl and the browser extension's service worker send no Origin
        if (!origin || config.corsOrigins.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
      credentials: true
    })
  );
  app.use('/api/v1', apiLimiter);
  app.use(['/api/v1/auth/login', '/api/v1/auth/register'], credentialLimiter);
  app.use(['/api/v1/auth/refresh', '/api/v1/auth/logout'], sessionLimiter);
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use(morgan(config.nodeEnv === 'production' ? 'combined' : 'dev'));

  app.use('/api/v1/health', healthRoute);
  app.use('/api/v1/auth', authRoute);
  app.use('/api/v1/scans', scanRoute);
  app.use('/api/v1/threat-intel', threatIntelRoute);
  app.use('/api/v1/assistant', assistantRoute);
  app.use('/api/v1/training', trainingRoute);
  app.use('/api/v1/reports', reportRoute);
  app.use('/api/v1/settings', settingsRoute);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
