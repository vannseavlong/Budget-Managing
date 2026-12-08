import { Router } from 'express';
import { authenticateToken } from '../middleware/auth';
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

router.use(authenticateToken, warmCache);

router.get('/', getTransactions);
router.post('/', createTransaction);

// Must come before /:id so 'summary'/'import' aren't swallowed as an id.
router.get('/summary', getTransactionSummary);
router.post('/import', importTransactions);

router.get('/:id', getTransaction);
router.put('/:id', updateTransaction);
router.delete('/:id', deleteTransaction);

export default router;
