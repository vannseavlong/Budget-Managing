import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from '@testing-library/react';
import TelegramConnectionCard from '../../components/common/TelegramConnectionCard';
import * as telegram from '../../lib/telegram-service';
import { showToast } from '../../hooks/useToast';

jest.mock('../../lib/telegram-service', () => ({
  ...jest.requireActual('../../lib/telegram-service'),
  getTelegramStatus: jest.fn(),
  getConnectLink: jest.fn(),
  disconnectTelegram: jest.fn(),
  openInNewTab: jest.fn(async (getUrl: () => Promise<string>) => {
    await getUrl();
  }),
}));
jest.mock('../../hooks/useToast', () => ({ showToast: jest.fn() }));
jest.mock('next/image', () => ({
  __esModule: true,
  default: (props: { alt: string }) => <span>{props.alt}</span>,
}));

const t = telegram as jest.Mocked<typeof telegram>;
const LINK = 'https://t.me/budget_bot?start=c_abc';

beforeEach(() => {
  jest.clearAllMocks();
  t.getTelegramStatus.mockResolvedValue({ isConnected: false });
  t.getConnectLink.mockResolvedValue({ url: LINK, expiresAt: new Date() });
});

describe('TelegramConnectionCard', () => {
  it('asks the server for a signed link on Connect', async () => {
    render(<TelegramConnectionCard />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Connect to Telegram' })
    );
    await waitFor(() => expect(t.getConnectLink).toHaveBeenCalledTimes(1));
    expect(t.openInNewTab).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/link works once/)).toBeInTheDocument();
  });

  it('shows a toast when the link cannot be made', async () => {
    t.getConnectLink.mockRejectedValue(new Error('503'));
    render(<TelegramConnectionCard />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Connect to Telegram' })
    );
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        expect.objectContaining({ variant: 'destructive' })
      )
    );
  });

  it('checks again when the user comes back from Telegram', async () => {
    render(<TelegramConnectionCard />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Connect to Telegram' })
    );
    await screen.findByText(/link works once/);
    t.getTelegramStatus.mockResolvedValue({
      isConnected: true,
      username: 'al',
    });
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(await screen.findByText('@al')).toBeInTheDocument();
  });

  it('disconnects after confirming', async () => {
    t.getTelegramStatus.mockResolvedValue({
      isConnected: true,
      username: 'al',
    });
    t.disconnectTelegram.mockResolvedValue();
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    render(<TelegramConnectionCard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Disconnect' }));
    expect(
      await screen.findByRole('button', { name: 'Connect to Telegram' })
    ).toBeInTheDocument();
    expect(t.disconnectTelegram).toHaveBeenCalled();
  });

  it('opens the bot chat without asking for a new connect link', async () => {
    t.getTelegramStatus.mockResolvedValue({
      isConnected: true,
      username: 'al',
      botUrl: 'https://t.me/budget_bot',
    });
    const open = jest.spyOn(window, 'open').mockReturnValue(null);
    render(<TelegramConnectionCard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Open Bot' }));
    expect(open).toHaveBeenCalledWith(
      'https://t.me/budget_bot',
      '_blank',
      'noopener,noreferrer'
    );
    expect(t.getConnectLink).not.toHaveBeenCalled();
  });

  it('says loading failed instead of "Not connected", and retries', async () => {
    t.getTelegramStatus.mockRejectedValueOnce(new Error('offline'));
    render(<TelegramConnectionCard />);
    expect(await screen.findByText(/Couldn.t load/)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Connect to Telegram' })
    ).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('button', { name: 'Connect to Telegram' })
    ).toBeInTheDocument();
  });

  it('checks status once when focus and visibility fire together', async () => {
    render(<TelegramConnectionCard />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Connect to Telegram' })
    );
    await screen.findByText(/link works once/);
    t.getTelegramStatus.mockClear();
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(t.getTelegramStatus).toHaveBeenCalledTimes(1);
  });

  it('leaves ?telegram_connected for the Settings page to read', async () => {
    window.history.replaceState({}, '', '/settings?telegram_connected=true');
    render(<TelegramConnectionCard />);
    await screen.findByRole('button', { name: 'Connect to Telegram' });
    expect(window.location.search).toBe('?telegram_connected=true');
    window.history.replaceState({}, '', '/');
  });
});
