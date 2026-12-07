import { Request, Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './auth';
import { warmUserCache } from '../services/sheetDb/userContext';

/**
 * Mount after `authenticateToken` on routes that read the user's sheet.
 * The first request after login (or after the cache TTL lapses) pays for one
 * batched read of every common table; the rest of the page's parallel
 * requests join that same in-flight request and then hit the cache.
 */
export const warmCache = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  const user = (req as AuthenticatedRequest).user;
  // Only warm for reads: a write invalidates its own tab anyway, so there's
  // nothing to gain from delaying it behind a bulk read.
  if (user?.spreadsheetId && req.method === 'GET') {
    await warmUserCache(user.email, user.spreadsheetId);
  }
  next();
};
