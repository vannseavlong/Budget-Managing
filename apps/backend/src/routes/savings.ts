import { Router } from 'express';
import { authenticateToken } from '../middleware/auth';
import { warmCache } from '../middleware/warmCache';
import {
  getSavingsGoals,
  getSavingsGoal,
  createSavingsGoal,
  updateSavingsGoal,
  deleteSavingsGoal,
  getSavingsEntries,
  createSavingsEntry,
  updateSavingsEntry,
  deleteSavingsEntry,
} from '../controllers/savings';

const router: Router = Router();

router.use(authenticateToken, warmCache);

router.get('/', getSavingsGoals);
router.post('/', createSavingsGoal);
router.get('/:id', getSavingsGoal);
router.put('/:id', updateSavingsGoal);
router.delete('/:id', deleteSavingsGoal);
router.get('/:id/entries', getSavingsEntries);
router.post('/:id/entries', createSavingsEntry);
router.put('/:id/entries/:entryId', updateSavingsEntry);
router.delete('/:id/entries/:entryId', deleteSavingsEntry);

export default router;
