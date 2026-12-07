import { logger } from '../../utils/logger';

/**
 * Boot-time probe of the admin refresh token in GOOGLE_ADMIN_TOKENS.
 *
 * Without this, a dead token only surfaces as an `invalid_grant` stack
 * trace buried in an unrelated request's error log (login callback, first
 * data read…), and every Sheets-backed endpoint 500s with no hint why. This
 * calls Google's token endpoint directly — that endpoint isn't part of the
 * Sheets quota — and logs one actionable line instead. Never throws and
 * never blocks startup.
 */
export async function checkAdminTokens(): Promise<void> {
  const raw = process.env.GOOGLE_ADMIN_TOKENS;
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!raw || !clientId || !clientSecret) {
    logger.warn(
      'GOOGLE_ADMIN_TOKENS / GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET not ' +
        'all set — Sheets-backed endpoints will fail until they are.'
    );
    return;
  }

  let tokens: { refresh_token?: string; refresh_token_expires_in?: number };
  try {
    tokens = JSON.parse(raw);
  } catch {
    logger.error('GOOGLE_ADMIN_TOKENS is not valid JSON.');
    return;
  }
  if (!tokens.refresh_token) {
    logger.error(
      'GOOGLE_ADMIN_TOKENS has no refresh_token — re-run `lsdb auth`.'
    );
    return;
  }

  try {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: tokens.refresh_token,
        grant_type: 'refresh_token',
      }),
    });
    const body = (await res.json()) as { error?: string };

    if (res.ok) {
      logger.info('Admin Google refresh token is valid.');
      if (tokens.refresh_token_expires_in) {
        logger.warn(
          `GOOGLE_ADMIN_TOKENS carries refresh_token_expires_in=` +
            `${tokens.refresh_token_expires_in}s — the Google OAuth consent ` +
            'screen is in "Testing" mode, so this token expires after 7 ' +
            'days. Publish the app to "In production" to stop this.'
        );
      }
    } else if (body.error === 'invalid_grant') {
      logger.error(
        'Admin Google refresh token was rejected (invalid_grant): revoked ' +
          'or expired — every Sheets-backed request will fail. Re-run ' +
          '`npx lsdb auth --force` in apps/backend and update ' +
          'GOOGLE_ADMIN_TOKENS. If it keeps dying after ~7 days, the ' +
          'consent screen is in "Testing" mode: publish it to production.'
      );
    } else {
      logger.error(`Admin token probe failed: ${res.status} ${body.error}`);
    }
  } catch (error) {
    logger.warn(
      `Admin token probe skipped (network): ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }
}
