import nodemailer, { type Transporter } from 'nodemailer';
import { logger } from '../../utils/logger';

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (transporter) return transporter;

  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    throw new Error(
      'SMTP is not configured: set SMTP_HOST, SMTP_USER and SMTP_PASS ' +
        '(and optionally SMTP_PORT, SMTP_SECURE, SMTP_FROM).'
    );
  }

  transporter = nodemailer.createTransport({
    host,
    port,
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user, pass },
  });

  return transporter;
}

/**
 * Best-effort by design — callers (register.ts) must not fail account
 * creation just because SMTP is unreachable or misconfigured.
 */
export async function sendVerificationEmail(
  to: string,
  verifyUrl: string
): Promise<void> {
  try {
    await getTransporter().sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject: 'Verify your Budget Manager email',
      html:
        `<p>Welcome to Budget Manager!</p>` +
        `<p>Click the link below to verify your email address:</p>` +
        `<p><a href="${verifyUrl}">${verifyUrl}</a></p>` +
        `<p>This link expires in 24 hours.</p>`,
    });
  } catch (error) {
    logger.error('Failed to send verification email:', error);
  }
}
