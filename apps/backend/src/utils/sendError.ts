import { Response } from 'express';
import { z } from 'zod';
import { logger } from './logger';
import { safeError } from './safeError';

/**
 * 400 with the Zod issues for a validation error; otherwise logs a
 * redacted summary (never the raw error, see safeError) and sends a 500
 * with `message`.
 */
export function sendError(
  res: Response,
  error: unknown,
  message: string
): void {
  if (error instanceof z.ZodError) {
    res.status(400).json({
      success: false,
      message: 'Validation error',
      errors: error.issues,
    });
    return;
  }
  logger.error(message, safeError(error));
  res.status(500).json({ success: false, message });
}
