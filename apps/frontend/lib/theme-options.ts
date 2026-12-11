import { Monitor, Moon, Sun } from 'lucide-react';

/** Theme choices shared by the account menu and the Settings page. */
export const THEME_OPTIONS = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
] as const;

export type ThemeChoice = (typeof THEME_OPTIONS)[number]['value'];
