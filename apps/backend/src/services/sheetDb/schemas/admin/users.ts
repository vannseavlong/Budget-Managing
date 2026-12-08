import { defineTable, string, date, boolean } from 'longcelot-sheet-db';

// The single account registry for both auth methods (Google OAuth +
// email/password), keyed by email. Identity is the email address, not the
// method — see controllers/auth/* for the account-linking rule. lsdb's own
// `createUserSheet()` writes the first row here directly (user_id, role,
// email, actor_sheet_id, plus whatever `extraFields` the caller passes).
export default defineTable({
  name: 'users',
  actor: 'admin',
  timestamps: true,
  columns: {
    user_id: string().required().unique(),
    email: string().required().unique(),
    role: string().enum(['admin', 'user']).default('user'),
    actor_sheet_id: string().required(),
    password_hash: string(),
    google_sub: string(),
    name: string().required(),
    last_login_at: date(),
    // The Telegram chat linked to this account. Written only by the bot's
    // `/start c_<token>` handler after verifying a signed, single-use link
    // (see controllers/telegram/connectionStore.ts), so the webhook, which
    // only has a chat id, can find the account. A chat_id without
    // chat_linked_at predates signed links and is ignored.
    chat_id: string(),
    chat_linked_at: date(),
    // One-time value inside the current connect link; cleared when used.
    link_nonce: string(),
    // Password signups only — Google-only accounts have no meaningful
    // "verified" state, so this column is irrelevant (left false/unused)
    // for them.
    email_verified: boolean().default(false),
  },
});
