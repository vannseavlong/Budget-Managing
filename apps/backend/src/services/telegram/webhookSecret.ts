import { timingSafeEqual } from 'crypto';

export const SECRET_HEADER = 'x-telegram-bot-api-secret-token';

/**
 * Telegram sends the `secret_token` given to setWebhook in this header on
 * every update. Without it anyone who knows the URL could post fake
 * updates. When TELEGRAM_WEBHOOK_SECRET is unset, every update is rejected
 * in production; outside production it is allowed (local dev, tests).
 */
export function isAuthenticWebhook(
  headerValue: string | string[] | undefined,
  secret = process.env.TELEGRAM_WEBHOOK_SECRET,
  isProduction = process.env.NODE_ENV === 'production'
): boolean {
  if (!secret) return !isProduction;
  if (typeof headerValue !== 'string') return false;
  const a = Buffer.from(headerValue);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
