import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticateToken, AuthenticatedRequest } from '../middleware/auth';
import { warmCache } from '../middleware/warmCache';
import {
  getTransactions,
  getTransaction,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  getTransactionSummary,
  importTransactions,
} from '../controllers/transactions';

const router: Router = Router();

/**
 * Per-user cap on bulk imports, on top of the app-wide per-IP limiter: each
 * import reads the whole transactions tab and appends up to 10 chunks.
 */
export const importLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  // Only imports that ran count: fixing a 400 or waiting out a 409 is free.
  skipFailedRequests: true,
  keyGenerator: (req) => (req as AuthenticatedRequest).user!.email,
  message: {
    success: false,
    message: 'Too many imports, please wait a minute and try again.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

router.use(authenticateToken, warmCache);

router.get('/', getTransactions);
router.post('/', createTransaction);

// Must come before /:id so 'summary'/'import' aren't swallowed as an id.
router.get('/summary', getTransactionSummary);
router.post('/import', importLimiter, importTransactions);

router.get('/:id', getTransaction);
router.put('/:id', updateTransaction);
router.delete('/:id', deleteTransaction);

export default router;
