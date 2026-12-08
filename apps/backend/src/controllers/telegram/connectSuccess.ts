import { Request, Response } from 'express';

/**
 * GET /api/v1/telegram/connect-success — public redirect target that sends
 * the browser back to Settings after linking. It reads nothing but an
 * optional display username and changes no data: the link itself happens
 * in the bot's `/start` handler.
 */
export function connectSuccess(req: Request, res: Response): void {
  const { telegram_username } = req.query;
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
  const params = new URLSearchParams({ telegram_connected: 'true' });
  if (typeof telegram_username === 'string' && telegram_username) {
    params.set('username', telegram_username.slice(0, 64));
  }
  res.redirect(`${frontendUrl}/settings?${params.toString()}`);
}
