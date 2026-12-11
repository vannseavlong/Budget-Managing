import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  Wallet,
  Target,
  Tags,
  Settings,
  Calendar,
  CalendarRange,
  PieChart,
  ShieldCheck,
  PiggyBank,
  HandCoins,
  Home,
  FileText,
} from 'lucide-react';

export interface NavItem {
  name: string;
  href: string;
  icon: LucideIcon;
}

/** Every page, in sidebar order. Admin is added separately for admins. */
export const NAV_ITEMS: NavItem[] = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Budget', href: '/budget', icon: Wallet },
  { name: 'Tracker', href: '/tracker', icon: Calendar },
  { name: 'Spend Limits', href: '/goals', icon: Target },
  { name: 'Savings', href: '/savings', icon: PiggyBank },
  { name: 'Debts', href: '/debts', icon: HandCoins },
  { name: 'Planner', href: '/planner', icon: CalendarRange },
  { name: 'Categories', href: '/categories', icon: Tags },
  { name: 'Summary', href: '/summary', icon: PieChart },
  { name: 'Settings', href: '/settings', icon: Settings },
];

export const ADMIN_NAV_ITEM: NavItem = {
  name: 'Admin',
  href: '/admin',
  icon: ShieldCheck,
};

/** Pages for this user: everything, plus Admin for admins. */
export function navItemsFor(role?: string): NavItem[] {
  return role === 'admin' ? [...NAV_ITEMS, ADMIN_NAV_ITEM] : NAV_ITEMS;
}

/** Pages with their own tab in the phone bottom bar (short labels). */
export const BOTTOM_BAR_TABS: NavItem[] = [
  { name: 'Home', href: '/dashboard', icon: Home },
  { name: 'Track', href: '/tracker', icon: Calendar },
  { name: 'Budget', href: '/budget', icon: Wallet },
  { name: 'Summary', href: '/summary', icon: FileText },
];

/** Everything else goes in the bottom bar's "More" menu. */
export function moreNavItemsFor(role?: string): NavItem[] {
  const tabHrefs = new Set(BOTTOM_BAR_TABS.map((tab) => tab.href));
  return navItemsFor(role).filter((item) => !tabHrefs.has(item.href));
}

/** True when `pathname` is `href` or a page below it. */
export function isActivePath(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}
