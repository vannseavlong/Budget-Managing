import { createHmac } from 'crypto';
import {
  createLinkToken,
  LINK_TTL_MS,
  linkSigningKey,
  verifyLinkToken,
} from '../src/services/telegram/linkToken';

const key = createHmac('sha256', 'test-secret')
  .update('telegram-link-v1')
  .digest();
const otherKey = createHmac('sha256', 'other')
  .update('telegram-link-v1')
  .digest();
const ROW = 'V1StGXR8_Z5jdHi6B-myT'; // nanoid-shaped, 21 chars
const NONCE = 'n0nce-_8';
const NOW = Date.UTC(2026, 11, 8, 12);

describe('Telegram link tokens', () => {
  it('round-trips and fits Telegram start-parameter rules', () => {
    const token = createLinkToken(ROW, NONCE, NOW, key);
    expect(token).toMatch(/^c_[A-Za-z0-9_-]+$/);
    expect(token.length).toBe(60);
    expect(verifyLinkToken(token, NOW + 1000, key)).toEqual({
      ok: true,
      rowId: ROW,
      nonce: NONCE,
    });
  });

  it('expires after 15 minutes', () => {
    const token = createLinkToken(ROW, NONCE, NOW, key);
    expect(verifyLinkToken(token, NOW + LINK_TTL_MS - 1000, key).ok).toBe(true);
    expect(verifyLinkToken(token, NOW + LINK_TTL_MS + 1000, key)).toEqual({
      ok: false,
      error: 'expired',
    });
  });

  it('rejects any tampering: other account id, later expiry, edited signature', () => {
    const token = createLinkToken(ROW, NONCE, NOW, key);
    const body = token.slice(2, -22);
    const sig = token.slice(-22);

    const otherRow = `c_${'A'.repeat(21)}${body.slice(-15)}${sig}`;
    expect(verifyLinkToken(otherRow, NOW, key)).toEqual({
      ok: false,
      error: 'invalid',
    });

    const later = `c_${body.slice(0, -7)}zzzzzzz${sig}`;
    expect(verifyLinkToken(later, NOW, key)).toEqual({
      ok: false,
      error: 'invalid',
    });

    const otherNonce = `c_${body.slice(0, 21)}AAAAAAAA${body.slice(-7)}${sig}`;
    expect(verifyLinkToken(otherNonce, NOW, key)).toEqual({
      ok: false,
      error: 'invalid',
    });

    const flipped = token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A');
    expect(verifyLinkToken(flipped, NOW, key)).toEqual({
      ok: false,
      error: 'invalid',
    });
  });

  it('rejects tokens signed with another secret', () => {
    const token = createLinkToken(ROW, NONCE, NOW, otherKey);
    expect(verifyLinkToken(token, NOW, key)).toEqual({
      ok: false,
      error: 'invalid',
    });
  });

  it('rejects malformed and oversized input without throwing', () => {
    for (const bad of [
      '',
      'c_',
      'c_short',
      'connect_alice_at_x_dot_io',
      `c_${'a'.repeat(100)}`,
      'c_../../etc/passwd',
      'c_' + 'a'.repeat(29),
    ]) {
      expect(verifyLinkToken(bad, NOW, key).ok).toBe(false);
    }
  });

  it('refuses to sign ids that are not lsdb-shaped', () => {
    expect(() => createLinkToken('a@b.c', NONCE, NOW, key)).toThrow();
    expect(() => createLinkToken('x'.repeat(40), NONCE, NOW, key)).toThrow();
    expect(() => createLinkToken(ROW, 'short', NOW, key)).toThrow();
  });

  it('needs a secret in production', () => {
    expect(() =>
      linkSigningKey({ NODE_ENV: 'production' } as NodeJS.ProcessEnv)
    ).toThrow();
    expect(
      linkSigningKey({
        NODE_ENV: 'production',
        JWT_SECRET: 'j',
      } as NodeJS.ProcessEnv)
    ).toHaveLength(32);
    // TELEGRAM_LINK_SECRET wins over JWT_SECRET.
    expect(
      linkSigningKey({
        JWT_SECRET: 'j',
        TELEGRAM_LINK_SECRET: 't',
      } as NodeJS.ProcessEnv)
    ).not.toEqual(linkSigningKey({ JWT_SECRET: 'j' } as NodeJS.ProcessEnv));
  });
});
