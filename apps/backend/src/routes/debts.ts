import { Router } from 'express';
import { authenticateToken } from '../middleware/auth';
import { warmCache } from '../middleware/warmCache';
import {
  getDebts,
  getDebt,
  createDebt,
  updateDebt,
  deleteDebt,
  getDebtPayments,
  createDebtPayment,
  updateDebtPayment,
  deleteDebtPayment,
} from '../controllers/debts';

const router: Router = Router();

router.use(authenticateToken, warmCache);

router.get('/', getDebts);
router.post('/', createDebt);
router.get('/:id', getDebt);
router.put('/:id', updateDebt);
router.delete('/:id', deleteDebt);
router.get('/:id/payments', getDebtPayments);
router.post('/:id/payments', createDebtPayment);
router.put('/:id/payments/:paymentId', updateDebtPayment);
router.delete('/:id/payments/:paymentId', deleteDebtPayment);

export default router;
