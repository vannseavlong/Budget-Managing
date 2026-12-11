/**
 * Server and integration status for the admin dashboard. Only reports
 * whether each integration is configured (a boolean), never the value of a
 * secret or any setting itself.
 */
export interface AdminSystemStatus {
  serverTime: string;
  uptimeSeconds: number;
  version: string;
  nodeVersion: string;
  environment: string;
  integrations: {
    googleSignIn: boolean;
    emailDelivery: boolean;
    telegramBot: boolean;
    telegramWebhookSecret: boolean;
  };
}

function isSet(...names: string[]): boolean {
  return names.every((name) => {
    const value = process.env[name];
    return typeof value === 'string' && value.trim() !== '';
  });
}

export function getSystemStatus(): AdminSystemStatus {
  return {
    serverTime: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    version: process.env.npm_package_version || '1.0.0',
    nodeVersion: process.version,
    environment: process.env.NODE_ENV || 'development',
    integrations: {
      googleSignIn: isSet(
        'GOOGLE_CLIENT_ID',
        'GOOGLE_CLIENT_SECRET',
        'GOOGLE_REDIRECT_URI'
      ),
      emailDelivery: isSet('SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'),
      telegramBot: isSet('TELEGRAM_BOT_TOKEN'),
      telegramWebhookSecret: isSet('TELEGRAM_WEBHOOK_SECRET'),
    },
  };
}
