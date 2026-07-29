import multer from 'multer';
import { ValidationError } from '../utils/errors';

const MAX_FILE_SIZE_MB = 10;

const upload = multer({
  storage: multer.memoryStorage(), // buffer only — we never write to disk
  limits: { fileSize: MAX_FILE_SIZE_MB * 1024 * 1024 },
  fileFilter(_req, file, callback) {
    // Allow .eml and plain text
    const allowed = ['message/rfc822', 'text/plain', 'application/octet-stream'];
    const isEml = file.originalname.toLowerCase().endsWith('.eml');
    if (allowed.includes(file.mimetype) || isEml) {
      callback(null, true);
    } else {
      callback(new ValidationError('Only .eml files are accepted'));
    }
  }
});

export const uploadEml = upload.single('file');
