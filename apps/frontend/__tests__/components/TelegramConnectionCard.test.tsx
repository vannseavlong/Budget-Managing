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
});
