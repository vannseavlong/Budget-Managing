import { Router } from 'express';
import { authenticateToken } from '../middleware/auth';
import { perUserLimiter } from '../middleware/perUserLimiter';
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
export const importLimiter = perUserLimiter({
  limit: 10,
  message: 'Too many imports, please wait a minute and try again.',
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
