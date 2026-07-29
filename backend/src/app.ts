import express, { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { config } from './config/env';
import healthRoute from './routes/health.route';
import authRoute from './routes/auth.route';
import scanRoute from './routes/scan.route';
import { errorHandler, notFoundHandler } from './middleware/error-handler';

export function createApp(): Express {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin, credentials: true }));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use(morgan(config.nodeEnv === 'production' ? 'combined' : 'dev'));

  app.use('/api/v1/health', healthRoute);
  app.use('/api/v1/auth', authRoute);
  app.use('/api/v1/scans', scanRoute);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
