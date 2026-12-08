import rateLimit from 'express-rate-limit';
import { AuthenticatedRequest } from './auth';

/**
 * A per-user (by email) cap for expensive bulk endpoints, on top of the
 * app-wide per-IP limiter. Mount after `authenticateToken`. Only requests
 * that succeeded count: fixing a 400 or waiting out a 409 is free.
 */
export function perUserLimiter(options: {
  limit: number;
  windowMs?: number;
  message: string;
}) {
  return rateLimit({
    windowMs: options.windowMs ?? 60 * 1000,
    limit: options.limit,
    skipFailedRequests: true,
    keyGenerator: (req) => (req as AuthenticatedRequest).user!.email,
    message: { success: false, message: options.message },
    standardHeaders: true,
    legacyHeaders: false,
  });
}
