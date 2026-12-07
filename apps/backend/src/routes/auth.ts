import { Router } from 'express';
import { authenticateToken } from '../middleware/auth';
import { warmCache } from '../middleware/warmCache';
import {
  googleAuth,
  googleCallback,
  register,
  login,
  refresh,
  getProfile,
  logout,
  verifyEmail,
} from '../controllers/auth';

const router: Router = Router();

// Public routes
router.get('/google', googleAuth);
router.get('/callback', googleCallback);
router.post('/register', register);
router.post('/login', login);
router.post('/refresh', refresh);
router.post('/verify-email', verifyEmail);

// Protected routes
router.get('/profile', authenticateToken, warmCache, getProfile);
router.post('/logout', authenticateToken, logout);

export default router;
