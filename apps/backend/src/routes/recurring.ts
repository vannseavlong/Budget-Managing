import { Router } from 'express';
import { authenticateToken } from '../middleware/auth';
import { perUserLimiter } from '../middleware/perUserLimiter';
import { warmCache } from '../middleware/warmCache';
import {
  getRecurringRules,
  getRecurringRule,
  createRecurringRule,
  updateRecurringRule,
  deleteRecurringRule,
  runRecurring,
} from '../controllers/recurring';

const router: Router = Router();

/**
 * The app calls `run` once per session; each run reads three whole tabs
 * (rules, categories, recurring transactions) and may append up to 10
 * chunks, so cap it per user on top of the app-wide per-IP limiter.
 */
export const runLimiter = perUserLimiter({
  limit: 10,
  message: 'Too many recurring runs, please wait a minute and try again.',
});

router.use(authenticateToken, warmCache);

router.get('/', getRecurringRules);
router.post('/', createRecurringRule);

// Must come before /:id.
router.post('/run', runLimiter, runRecurring);

router.get('/:id', getRecurringRule);
router.put('/:id', updateRecurringRule);
router.delete('/:id', deleteRecurringRule);

export default router;
