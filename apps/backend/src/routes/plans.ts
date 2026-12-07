import { Router } from 'express';
import { authenticateToken } from '../middleware/auth';
import { warmCache } from '../middleware/warmCache';
import { getPlans, upsertPlan, deletePlan } from '../controllers/plans';

const router: Router = Router();

router.use(authenticateToken, warmCache);

router.get('/', getPlans);
router.post('/', upsertPlan);
router.delete('/:id', deletePlan);

export default router;
