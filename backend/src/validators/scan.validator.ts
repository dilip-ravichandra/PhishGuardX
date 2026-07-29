import { body } from 'express-validator';
import type { ValidationChain } from 'express-validator';

export const scanTextValidators: ValidationChain[] = [
  body('text')
    .trim()
    .isLength({ min: 10, max: 100_000 })
    .withMessage('Email text must be between 10 and 100,000 characters')
];
