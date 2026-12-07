import { Router } from 'express';
import { authenticateToken, requireAdmin } from '../middleware/auth';
import {
  getMessages,
  sendMessage,
  configureWebhook,
  handleWebhook,
  setupNotifications,
  getConnectionStatus,
  disconnectTelegram,
  connectSuccess,
  getLinkUrl,
} from '../controllers/telegram';

const router: Router = Router();

// Public: Telegram's servers call the webhook, which checks the secret
// token header itself (services/telegram/webhookSecret.ts once quick-add
// lands). The debug/test/fix-connection routes that used to sit here let
// anyone read or rewrite Telegram links without logging in, and were
// removed (docs/BACKEND_REBUILD_PLAN.md §7).
router.post('/webhook', handleWebhook);

// Bot-driven redirect target: the browser arrives from Telegram with no
// app JWT.
router.get('/connect-success', connectSuccess);

router.use(authenticateToken);

router.get('/link', getLinkUrl);
router.get('/messages', getMessages);
router.post('/send', sendMessage);
router.post('/setup-notifications', setupNotifications);
router.get('/status', getConnectionStatus);
router.post('/disconnect', disconnectTelegram);
router.post('/configure', requireAdmin, configureWebhook);

export default router;
