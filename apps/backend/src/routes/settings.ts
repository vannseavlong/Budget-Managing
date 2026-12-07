import { Router } from 'express';
import { authenticateToken } from '../middleware/auth';
import { warmCache } from '../middleware/warmCache';
import { getSettings, updateSettings } from '../controllers/settings';

const router: Router = Router();

router.use(authenticateToken, warmCache);

router.get('/', getSettings);
router.put('/', updateSettings);

export default router;
