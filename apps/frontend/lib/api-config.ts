/**
 * API Configuration - Centralized endpoint management
 * All API endpoints are defined here to avoid hardcoding throughout the app
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

// const RUNTIME_FALLBACK =
//   typeof window !== 'undefined'
//     ? `${window.location.protocol}//${window.location.hostname}:3001`
//     : 'http://localhost:3001';

// const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || RUNTIME_FALLBACK;

export const API_ENDPOINTS = {
  // Authentication endpoints
  AUTH: {
    GOOGLE: `${API_BASE_URL}/api/v1/auth/google`,
    CALLBACK: `${API_BASE_URL}/api/v1/auth/callback`,
    REGISTER: `${API_BASE_URL}/api/v1/auth/register`,
    LOGIN: `${API_BASE_URL}/api/v1/auth/login`,
    LOGOUT: `${API_BASE_URL}/api/v1/auth/logout`,
    REFRESH: `${API_BASE_URL}/api/v1/auth/refresh`,
    ME: `${API_BASE_URL}/api/v1/auth/profile`,
    VERIFY_EMAIL: `${API_BASE_URL}/api/v1/auth/verify-email`,
  },

  // Budget management endpoints
  BUDGETS: {
    LIST: `${API_BASE_URL}/api/v1/budgets`,
    CREATE: `${API_BASE_URL}/api/v1/budgets`,
    GET: (id: string) => `${API_BASE_URL}/api/v1/budgets/${id}`,
    UPDATE: (id: string) => `${API_BASE_URL}/api/v1/budgets/${id}`,
    DELETE: (id: string) => `${API_BASE_URL}/api/v1/budgets/${id}`,
    COPY: `${API_BASE_URL}/api/v1/budgets/copy`,
    ITEMS: `${API_BASE_URL}/api/v1/budgets/items`,
    INCOMES: `${API_BASE_URL}/api/v1/budgets/incomes`,
    INCOMES_UPDATE: (id: string) =>
      `${API_BASE_URL}/api/v1/budgets/incomes/${id}`,
    INCOMES_DELETE: (id: string) =>
      `${API_BASE_URL}/api/v1/budgets/incomes/${id}`,
    INCOMES_SUM: `${API_BASE_URL}/api/v1/budgets/incomes/sum`,
  },

  // Categories endpoints
  CATEGORIES: {
    LIST: `${API_BASE_URL}/api/v1/categories`,
    CREATE: `${API_BASE_URL}/api/v1/categories`,
    GET: (id: string) => `${API_BASE_URL}/api/v1/categories/${id}`,
    UPDATE: (id: string) => `${API_BASE_URL}/api/v1/categories/${id}`,
    DELETE: (id: string) => `${API_BASE_URL}/api/v1/categories/${id}`,
    MIGRATE_EMOJIS: `${API_BASE_URL}/api/v1/categories/migrate-emojis`,
  },

  // Transactions endpoints
  TRANSACTIONS: {
    LIST: `${API_BASE_URL}/api/v1/transactions`,
    CREATE: `${API_BASE_URL}/api/v1/transactions`,
    GET: (id: string) => `${API_BASE_URL}/api/v1/transactions/${id}`,
    UPDATE: (id: string) => `${API_BASE_URL}/api/v1/transactions/${id}`,
    DELETE: (id: string) => `${API_BASE_URL}/api/v1/transactions/${id}`,
    SUMMARY: `${API_BASE_URL}/api/v1/transactions/summary`,
    IMPORT: `${API_BASE_URL}/api/v1/transactions/import`,
  },

  // Goals endpoints
  GOALS: {
    LIST: `${API_BASE_URL}/api/v1/goals`,
    CREATE: `${API_BASE_URL}/api/v1/goals`,
    GET: (id: string) => `${API_BASE_URL}/api/v1/goals/${id}`,
    UPDATE: (id: string) => `${API_BASE_URL}/api/v1/goals/${id}`,
    DELETE: (id: string) => `${API_BASE_URL}/api/v1/goals/${id}`,
  },

  // Settings endpoints
  SETTINGS: {
    GET: `${API_BASE_URL}/api/v1/settings`,
    UPDATE: `${API_BASE_URL}/api/v1/settings`,
  },

  // Google Sheets integration
  SHEETS: {
    CONNECT: `${API_BASE_URL}/api/v1/sheets/connect`,
    SYNC: `${API_BASE_URL}/api/v1/sheets/sync`,
    DISCONNECT: `${API_BASE_URL}/api/v1/sheets/disconnect`,
  },

  // Telegram bot linking (all need the app JWT)
  TELEGRAM: {
    LINK: `${API_BASE_URL}/api/v1/telegram/link`,
    STATUS: `${API_BASE_URL}/api/v1/telegram/status`,
    DISCONNECT: `${API_BASE_URL}/api/v1/telegram/disconnect`,
  },

  // Admin-only endpoints
  ADMIN: {
    STATS: `${API_BASE_URL}/api/v1/admin/stats`,
    OVERVIEW: `${API_BASE_URL}/api/v1/admin/overview`,
    SYSTEM: `${API_BASE_URL}/api/v1/admin/system`,
  },

  // Spending plans (planner calendar)
  PLANS: {
    LIST: `${API_BASE_URL}/api/v1/plans`,
    UPSERT: `${API_BASE_URL}/api/v1/plans`,
    DELETE: (id: string) => `${API_BASE_URL}/api/v1/plans/${id}`,
  },

  // Savings pots and their deposits / withdrawals
  SAVINGS: {
    LIST: `${API_BASE_URL}/api/v1/savings`,
    CREATE: `${API_BASE_URL}/api/v1/savings`,
    GET: (id: string) => `${API_BASE_URL}/api/v1/savings/${id}`,
    UPDATE: (id: string) => `${API_BASE_URL}/api/v1/savings/${id}`,
    DELETE: (id: string) => `${API_BASE_URL}/api/v1/savings/${id}`,
    ENTRIES: (id: string) => `${API_BASE_URL}/api/v1/savings/${id}/entries`,
    ENTRY: (id: string, entryId: string) =>
      `${API_BASE_URL}/api/v1/savings/${id}/entries/${entryId}`,
  },

  // Debts and their payments
  DEBTS: {
    LIST: `${API_BASE_URL}/api/v1/debts`,
    CREATE: `${API_BASE_URL}/api/v1/debts`,
    GET: (id: string) => `${API_BASE_URL}/api/v1/debts/${id}`,
    UPDATE: (id: string) => `${API_BASE_URL}/api/v1/debts/${id}`,
    DELETE: (id: string) => `${API_BASE_URL}/api/v1/debts/${id}`,
    PAYMENTS: (id: string) => `${API_BASE_URL}/api/v1/debts/${id}/payments`,
    PAYMENT: (id: string, paymentId: string) =>
      `${API_BASE_URL}/api/v1/debts/${id}/payments/${paymentId}`,
  },

  // Recurring transaction rules and the catch-up run
  RECURRING: {
    LIST: `${API_BASE_URL}/api/v1/recurring`,
    CREATE: `${API_BASE_URL}/api/v1/recurring`,
    GET: (id: string) => `${API_BASE_URL}/api/v1/recurring/${id}`,
    UPDATE: (id: string) => `${API_BASE_URL}/api/v1/recurring/${id}`,
    DELETE: (id: string) => `${API_BASE_URL}/api/v1/recurring/${id}`,
    RUN: `${API_BASE_URL}/api/v1/recurring/run`,
  },
} as const;

export default API_ENDPOINTS;
