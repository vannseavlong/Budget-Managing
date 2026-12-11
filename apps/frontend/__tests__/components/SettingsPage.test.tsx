import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { ThemeProvider } from '@/components/providers/theme-provider';
import SettingsPage from '@/app/(protected)/settings/page';
import httpClient from '@/lib/http-client';

jest.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: {
      name: 'Tester One',
      email: 'tester@example.com',
      provider: 'google',
      role: 'user',
    },
  }),
}));
jest.mock('@/lib/http-client', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));
jest.mock('@/components/common/TelegramConnectionCard', () => ({
  __esModule: true,
  default: () => <div data-testid="telegram" />,
}));

const get = httpClient.get as jest.Mock;

const renderPage = () =>
  render(
    <ThemeProvider defaultTheme="light">
      <SettingsPage />
    </ThemeProvider>
  );

beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    ((() => ({
      matches: false,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    })) as unknown as typeof window.matchMedia);
});

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = '';
  get.mockResolvedValue({
    data: {
      success: true,
      user: { email: 'tester@example.com', name: 'T', spreadsheetId: 'abc123' },
    },
  });
});

describe('SettingsPage', () => {
  it('shows a section heading for each group', async () => {
    renderPage();
    await screen.findByRole('link', { name: /Open sheet/ });
    for (const name of [
      'Profile',
      'Connected apps',
      'Appearance',
      'Region',
      'Your data',
      'Danger zone',
      'About',
    ]) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    }
  });

  it('links to every section from the section nav', async () => {
    renderPage();
    await screen.findByRole('link', { name: /Open sheet/ });
    const nav = screen.getByRole('navigation', { name: 'Settings sections' });
    for (const [name, id] of [
      ['Profile', 'profile'],
      ['Danger zone', 'danger-zone'],
      ['About', 'about'],
    ]) {
      const link = within(nav).getByRole('link', { name });
      expect(link).toHaveAttribute('href', `#${id}`);
      expect(document.getElementById(id)).toContainElement(
        screen.getByRole('heading', { name })
      );
    }
  });

  it('switches the theme with the same setting as the account menu', async () => {
    renderPage();
    await screen.findByRole('link', { name: /Open sheet/ });
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }));
    expect(document.documentElement).toHaveClass('dark');
    expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
  });

  it("links to the user's own Google Sheet once the profile loads", async () => {
    renderPage();
    const link = await screen.findByRole('link', { name: /Open sheet/ });
    expect(link).toHaveAttribute(
      'href',
      'https://docs.google.com/spreadsheets/d/abc123'
    );
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('keeps Open sheet disabled when the profile has no sheet', async () => {
    get.mockResolvedValue({ data: { success: false } });
    renderPage();
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: /Open sheet/ })).toBeDisabled();
  });
});
