import type { AccessTokenPayload } from '../services/jwt.service';

// Multer attaches req.file for single-file uploads
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AccessTokenPayload;
      file?: Express.Multer.File;
    }
  }
}

export {};
