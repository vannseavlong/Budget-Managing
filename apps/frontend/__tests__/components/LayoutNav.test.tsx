import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Appbar } from '@/components/layout/Appbar';
import { Topbar } from '@/components/layout/Topbar';
import { Sidebar } from '@/components/layout/Sidebar';
import { AccountMenu, initialsOf } from '@/components/layout/AccountMenu';
import { CategoryTrendChart } from '@/components/charts/CategoryTrendChart';
import {
  NAV_ITEMS,
  isActivePath,
  moreNavItemsFor,
  navItemsFor,
} from '@/components/layout/nav-items';

let mockPathname = '/dashboard';
jest.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
}));

const logout = jest.fn();
let mockUser: Record<string, unknown> | null = {
  name: 'Seavlong Vann',
  email: 'sv@example.com',
  role: 'user',
};
jest.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: mockUser, logout }),
}));

const setTheme = jest.fn();
let mockTheme = 'system';
jest.mock('@/components/providers/theme-provider', () => ({
  useTheme: () => ({ theme: mockTheme, setTheme }),
}));

/** Radix dropdowns open from the keyboard in jsdom. */
function openMenu(name: RegExp | string) {
  fireEvent.keyDown(screen.getByRole('button', { name }), { key: 'Enter' });
}

beforeEach(() => {
  mockPathname = '/dashboard';
  mockUser = { name: 'Seavlong Vann', email: 'sv@example.com', role: 'user' };
  logout.mockReset();
  setTheme.mockReset();
  mockTheme = 'system';
});

describe('nav-items', () => {
  it('adds Admin only for admins', () => {
    expect(navItemsFor('user')).toEqual(NAV_ITEMS);
    expect(navItemsFor('admin').map((i) => i.name)).toContain('Admin');
  });

  it('puts every page without a bottom-bar tab in More', () => {
    expect(moreNavItemsFor('user').map((i) => i.name)).toEqual([
      'Spend Limits',
      'Savings',
      'Debts',
      'Planner',
      'Categories',
      'Settings',
    ]);
    expect(moreNavItemsFor('admin').map((i) => i.name)).toContain('Admin');
  });

  it('matches a page and the pages below it, not look-alikes', () => {
    expect(isActivePath('/savings', '/savings')).toBe(true);
    expect(isActivePath('/savings/abc', '/savings')).toBe(true);
    expect(isActivePath('/savingsx', '/savings')).toBe(false);
    expect(isActivePath(null, '/savings')).toBe(false);
  });

  it('makes initials of at most two letters', () => {
    expect(initialsOf('Seavlong Vann')).toBe('SV');
    expect(initialsOf('A B C')).toBe('AB');
    expect(initialsOf('  ')).toBe('U');
    expect(initialsOf(undefined)).toBe('U');
  });
});

describe('Appbar', () => {
  it('shows four tabs and More, and More lists the other pages', async () => {
    render(<Appbar />);
    const nav = screen.getByRole('navigation', { name: 'Primary' });
    expect(nav).toHaveTextContent('Home');
    expect(nav).toHaveTextContent('Summary');
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();

    openMenu(/^More pages/);
    const savings = await screen.findByRole('menuitem', { name: 'Savings' });
    expect(savings).toHaveAttribute('href', '/savings');
    expect(screen.getByRole('menuitem', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/settings'
    );
    expect(screen.queryByRole('menuitem', { name: 'Admin' })).toBeNull();
  });

  it('lists Admin in More for admins', async () => {
    mockUser = { ...mockUser, role: 'admin' };
    render(<Appbar />);
    openMenu(/^More pages/);
    expect(
      await screen.findByRole('menuitem', { name: 'Admin' })
    ).toHaveAttribute('href', '/admin');
  });

  it('marks More as the current section on a page inside it', () => {
    mockPathname = '/debts';
    render(<Appbar />);
    expect(
      screen.getByRole('button', { name: 'More pages, current section' })
    ).toHaveClass('bg-accent');
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute(
      'aria-current'
    );
  });

  it('marks the tab of the current page', () => {
    mockPathname = '/summary';
    render(<Appbar />);
    expect(screen.getByRole('link', { name: 'Summary' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(screen.getByRole('button', { name: 'More pages' })).not.toHaveClass(
      'bg-accent'
    );
  });
});

describe('Topbar', () => {
  it('has no search or notification buttons, only the account menu', () => {
    render(<Topbar />);
    expect(screen.queryByRole('button', { name: 'Search' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Notifications' })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Account menu' })
    ).toBeInTheDocument();
  });
});

describe('AccountMenu', () => {
  const { location } = window;
  beforeAll(() => {
    // jsdom can't navigate; capture the redirect instead.
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { href: '' },
    });
  });
  afterAll(() => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: location,
    });
  });

  it('shows the email, a Profile link and Logout', async () => {
    render(<AccountMenu variant="avatar" />);
    openMenu(/account menu/i);
    expect(await screen.findByText('sv@example.com')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Profile' })).toHaveAttribute(
      'href',
      '/settings'
    );
    expect(screen.queryByRole('menuitem', { name: 'Admin' })).toBeNull();
    expect(
      screen.getByRole('menuitem', { name: 'Logout' })
    ).toBeInTheDocument();
  });

  it('switches the theme from Appearance', async () => {
    mockTheme = 'dark';
    render(<AccountMenu variant="sidebar" />);
    openMenu(/account menu/i);
    const appearance = await screen.findByRole('menuitem', {
      name: 'Appearance',
    });
    fireEvent.keyDown(appearance, { key: 'ArrowRight' });
    const dark = await screen.findByRole('menuitemradio', { name: 'Dark' });
    expect(dark).toHaveAttribute('aria-checked', 'true');
    expect(
      screen.getByRole('menuitemradio', { name: 'System' })
    ).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Light' }));
    expect(setTheme).toHaveBeenCalledWith('light');
  });

  it('logs out and goes home', async () => {
    logout.mockResolvedValue(undefined);
    render(<AccountMenu variant="sidebar" />);
    openMenu(/account menu/i);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Logout' }));
    await waitFor(() => expect(window.location.href).toBe('/'));
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('still goes home when the server logout fails', async () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    logout.mockRejectedValue(new Error('offline'));
    window.location.href = '';
    render(<AccountMenu variant="avatar" />);
    openMenu(/account menu/i);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Logout' }));
    await waitFor(() => expect(window.location.href).toBe('/'));
    consoleError.mockRestore();
  });

  it('stays open and disabled while logging out, and ignores a second click', async () => {
    let finish: () => void = () => {};
    logout.mockReturnValue(
      new Promise<void>((resolve) => {
        finish = resolve;
      })
    );
    window.location.href = '';
    render(<AccountMenu variant="avatar" />);
    openMenu(/account menu/i);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Logout' }));

    const pending = await screen.findByRole('menuitem', {
      name: 'Logging out…',
    });
    expect(pending).toHaveAttribute('data-disabled');
    fireEvent.click(pending);
    expect(logout).toHaveBeenCalledTimes(1);
    expect(window.location.href).toBe('');

    finish();
    await waitFor(() => expect(window.location.href).toBe('/'));
  });
});

describe('Sidebar', () => {
  it('opens the account menu from the profile block', async () => {
    render(<Sidebar />);
    // The old standalone Logout button is gone.
    expect(screen.queryByRole('button', { name: 'Logout' })).toBeNull();
    // Voice control: the label contains the visible name.
    expect(
      screen.getByRole('button', { name: 'Seavlong Vann, account menu' })
    ).toBeInTheDocument();
    openMenu(/account menu/i);
    expect(
      await screen.findByRole('menuitem', { name: 'Profile' })
    ).toBeInTheDocument();
  });

  it('lists every page, plus Admin for admins', () => {
    mockUser = { ...mockUser, role: 'admin' };
    render(<Sidebar />);
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    for (const name of ['Savings', 'Debts', 'Planner', 'Admin']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument();
    }
  });
});

describe('CategoryTrendChart', () => {
  it('keeps the screen-reader table inside an sr-only wrapper', () => {
    render(
      <CategoryTrendChart
        trend={{
          series: [{ key: 's0', name: 'Rent', color: 'red' }],
          rows: [
            {
              year: 2026,
              month: 12,
              label: 'Dec',
              fullLabel: 'December 2026',
              total: 100,
              s0: 100,
            },
          ],
        }}
      />
    );
    const table = screen.getByRole('table', {
      name: 'Monthly spending by category',
    });
    // A <table> ignores sr-only's 1px width and widened phone pages.
    expect(table).not.toHaveClass('sr-only');
    expect(table.parentElement).toHaveClass('sr-only');
  });
});
