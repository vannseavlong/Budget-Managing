import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Signed, short-lived Telegram connect tokens.
 *
 * The app's Connect button asks the backend (with the user's JWT) for a
 * link `https://t.me/<bot>?start=c_<token>`. The token names the user's
 * admin `users` row and an expiry, signed with HMAC-SHA256, so only the
 * signed-in owner of an account can link a chat to it. This replaces the
 * old `/start connect_<email>` link, which anyone could forge.
 *
 * Layout (all within Telegram's start-parameter rules: at most 64 chars of
 * A-Z a-z 0-9 _ -): `c_` + rowId (lsdb nanoid, 21 chars) + expiry (unix
 * seconds, base36, 7 chars) + signature (first 16 bytes of the HMAC,
 * base64url, 22 chars) = 52 chars. The expiry and signature are fixed
 * width, so the row id is whatever comes before them.
 */

export const LINK_PREFIX = 'c_';
export const LINK_TTL_MS = 15 * 60 * 1000;
const EXP_LEN = 7;
const SIG_LEN = 22;
const ROW_ID = /^[A-Za-z0-9_-]{1,32}$/;
const START_PARAM = /^[A-Za-z0-9_-]{1,64}$/;

const DEV_FALLBACK_SECRET = 'dev-only-telegram-link-secret';

/**
 * TELEGRAM_LINK_SECRET if set, else JWT_SECRET (always set in real
 * deployments). Production refuses to sign or verify without one of them.
 * The key is derived per purpose so a link signature can never be
 * mistaken for anything else signed with JWT_SECRET.
 */
export function linkSigningKey(env: NodeJS.ProcessEnv = process.env): Buffer {
  const secret = env.TELEGRAM_LINK_SECRET || env.JWT_SECRET;
  if (!secret) {
    if (env.NODE_ENV === 'production') {
      throw new Error(
        'TELEGRAM_LINK_SECRET or JWT_SECRET must be set to sign Telegram links'
      );
    }
    return createHmac('sha256', DEV_FALLBACK_SECRET)
      .update('telegram-link-v1')
      .digest();
  }
  return createHmac('sha256', secret).update('telegram-link-v1').digest();
}

function sign(body: string, key: Buffer): string {
  return createHmac('sha256', key)
    .update(body)
    .digest()
    .subarray(0, 16)
    .toString('base64url');
}

export function createLinkToken(
  rowId: string,
  now: number = Date.now(),
  key: Buffer = linkSigningKey()
): string {
  if (!ROW_ID.test(rowId)) {
    throw new Error('Cannot sign a Telegram link for this account id');
  }
  const exp = Math.floor((now + LINK_TTL_MS) / 1000)
    .toString(36)
    .padStart(EXP_LEN, '0');
  const body = `${rowId}${exp}`;
  return `${LINK_PREFIX}${body}${sign(body, key)}`;
}

export type LinkTokenResult =
  { ok: true; rowId: string } | { ok: false; error: 'invalid' | 'expired' };

export function verifyLinkToken(
  startParam: string,
  now: number = Date.now(),
  key: Buffer = linkSigningKey()
): LinkTokenResult {
  if (!START_PARAM.test(startParam) || !startParam.startsWith(LINK_PREFIX)) {
    return { ok: false, error: 'invalid' };
  }
  const rest = startParam.slice(LINK_PREFIX.length);
  if (rest.length <= EXP_LEN + SIG_LEN) return { ok: false, error: 'invalid' };

  const body = rest.slice(0, -SIG_LEN);
  const given = Buffer.from(rest.slice(-SIG_LEN));
  const expected = Buffer.from(sign(body, key));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return { ok: false, error: 'invalid' };
  }

  const rowId = body.slice(0, -EXP_LEN);
  const exp = parseInt(body.slice(-EXP_LEN), 36);
  if (!ROW_ID.test(rowId) || !Number.isFinite(exp)) {
    return { ok: false, error: 'invalid' };
  }
  if (exp * 1000 < now) return { ok: false, error: 'expired' };
  return { ok: true, rowId };
}
