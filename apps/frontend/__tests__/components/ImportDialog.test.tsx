import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ImportDialog } from '@/components/import/ImportDialog';
import { ImportServiceError } from '@/lib/import-service';
import { headerKey } from '@/lib/csv-import';
import { chooseOption } from '@/test-utils/select';

const importTransactions = jest.fn();
const getAllTransactions = jest.fn();
const mutate = jest.fn();

jest.mock('@/lib/import-service', () => {
  const actual = jest.requireActual('@/lib/import-service');
  return {
    ...actual,
    importTransactions: (...args: unknown[]) => importTransactions(...args),
  };
});
jest.mock('@/lib/transactions-service', () => ({
  TransactionsService: {
    getAllTransactions: (...args: unknown[]) => getAllTransactions(...args),
  },
}));
jest.mock('swr', () => ({
  ...jest.requireActual('swr'),
  useSWRConfig: () => ({ mutate }),
}));

const categories = [
  { id: 'food', name: 'Food' },
  { id: 'travel', name: 'Travel' },
];

const HEADER = 'Date,Description,Amount';

function csv(lines: string[], header = HEADER): File {
  return new File([[header, ...lines].join('\n')], 'statement.csv', {
    type: 'text/csv',
  });
}

const storage = window.localStorage as jest.Mocked<Storage>;

function renderDialog(recent: unknown[] = []) {
  const onOpenChange = jest.fn();
  render(
    <ImportDialog
      open
      onOpenChange={onOpenChange}
      categories={categories}
      recentTransactions={recent as never}
    />
  );
  return { onOpenChange };
}

async function upload(file: File) {
  fireEvent.change(screen.getByLabelText('Statement file'), {
    target: { files: [file] },
  });
}

/** Uploads and waits for the mapping step. */
async function uploadAndMap(file: File) {
  await upload(file);
  await screen.findByRole('button', { name: 'Preview' });
}

async function toPreview(file: File) {
  await uploadAndMap(file);
  fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
  await screen.findByRole('button', { name: /^Import \d+ rows?$/ });
}

const checkbox = (text: string) =>
  screen.getByRole('checkbox', {
    name: new RegExp(`Import row \\d+: ${text}$`),
  });
const categorySelect = (text: string) =>
  screen.getByRole('combobox', {
    name: new RegExp(`Category for row \\d+: ${text}$`),
  });

beforeEach(() => {
  jest.clearAllMocks();
  storage.getItem.mockReturnValue(null);
  getAllTransactions.mockResolvedValue({ transactions: [], complete: true });
});

describe('ImportDialog', () => {
  it('refuses a non-CSV file and a file over 2 MB', async () => {
    renderDialog();
    await upload(new File(['x'], 'statement.xlsx'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /\.csv or \.tsv/
    );
    const big = new File(['x'], 'big.csv');
    Object.defineProperty(big, 'size', { value: 2 * 1024 * 1024 + 1 });
    await upload(big);
    expect(await screen.findByRole('alert')).toHaveTextContent(/2 MB/);
    expect(importTransactions).not.toHaveBeenCalled();
  });

  it('maps, previews and imports only the contract fields, then refreshes caches', async () => {
    renderDialog([
      {
        name: 'Coffee',
        amount: 3,
        category_id: 'food',
        date: '2026-11-01T12:00:00.000Z',
      },
    ]);
    importTransactions.mockResolvedValue({
      imported: 1,
      skipped_duplicates: [{ index: 1, reason: 'already_imported' }],
      transactions: [],
    });
    await uploadAndMap(
      csv([
        '2026-12-01,Coffee,-4.50',
        '2026-12-02,Salary,2000',
        '2026-12-03,Bus,-2',
        'bad,Broken,-1',
      ])
    );
    expect(screen.getByLabelText('Date column')).toHaveTextContent('Date');
    expect(screen.getByLabelText('Description column')).toHaveTextContent(
      'Description'
    );
    expect(screen.getByLabelText('Amount column')).toHaveTextContent('Amount');
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    await screen.findByRole('button', { name: /^Import/ });

    expect(storage.setItem).toHaveBeenCalledWith(
      `csv-import-mapping:${headerKey(['Date', 'Description', 'Amount'])}`,
      expect.any(String)
    );
    // Existing transactions in the file's range were fetched for dedupe.
    expect(getAllTransactions).toHaveBeenCalledTimes(1);

    expect(screen.getByText("Income rows aren't imported yet")).toBeVisible();
    expect(screen.getByText('Date not recognised')).toBeVisible();
    expect(checkbox('Broken')).toBeDisabled();
    expect(checkbox('Broken')).not.toBeChecked();
    // Suggested from an earlier "Coffee" transaction.
    expect(categorySelect('Coffee')).toHaveTextContent('Food');
    expect(categorySelect('Bus')).toHaveTextContent('Choose category');
    expect(screen.getByText(/1 selected row needs a category/)).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Import 2 rows' })
    ).toBeDisabled();

    chooseOption(
      screen.getByLabelText(/Category for all 1 unset row/),
      'Travel'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Set for unset rows' }));
    expect(categorySelect('Bus')).toHaveTextContent('Travel');

    fireEvent.click(screen.getByRole('button', { name: 'Import 2 rows' }));
    expect(
      await screen.findByText('Imported 1, skipped 1 duplicate.')
    ).toBeVisible();
    expect(importTransactions).toHaveBeenCalledWith([
      { date: '2026-12-01', name: 'Coffee', amount: 4.5, category_id: 'food' },
      { date: '2026-12-03', name: 'Bus', amount: 2, category_id: 'travel' },
    ]);
    expect(mutate).toHaveBeenCalledTimes(1);
    const matcher = mutate.mock.calls[0][0] as (key: unknown) => boolean;
    expect(matcher(['transactions', 500])).toBe(true);
    expect(matcher(['transactions-range', 'a', 'b'])).toBe(true);
    expect(matcher(['recurring', 'rules'])).toBe(false);
  });

  it('flips the sign for banks that show expenses as positive', async () => {
    renderDialog();
    await uploadAndMap(
      csv(['01/12/2026,Coffee,4.50', '25/12/2026,Refund,-10'], HEADER)
    );
    fireEvent.click(
      screen.getByLabelText('Expenses are positive numbers in this file')
    );
    // 25/12 decides day-first.
    expect(screen.getByLabelText('Date format')).toHaveTextContent('Day first');
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    await screen.findByRole('button', { name: 'Import 1 row' });
    expect(checkbox('Coffee')).toBeChecked();
    expect(screen.getByText('Dec 1, 2026')).toBeVisible();
    expect(screen.getByText("Income rows aren't imported yet")).toBeVisible();
  });

  it('flags duplicates against existing transactions and within the file', async () => {
    getAllTransactions.mockResolvedValue({
      transactions: [
        {
          name: 'COFFEE',
          amount: 4.5,
          category_id: 'food',
          date: '2026-12-01T12:00:00.000Z',
        },
      ],
      complete: true,
    });
    renderDialog();
    await toPreview(
      csv([
        '2026-12-01,Coffee,-4.50',
        '2026-12-02,Bus,-2',
        '2026-12-02,bus,-2.00',
      ])
    );
    expect(checkbox('Coffee')).not.toBeChecked();
    expect(
      screen.getByText('Looks like a transaction you already have')
    ).toBeVisible();
    expect(checkbox('Bus')).toBeChecked();
    expect(checkbox('bus')).not.toBeChecked();
    expect(
      screen.getByText('Same as an earlier row in this file')
    ).toBeVisible();
  });

  it('still previews when existing transactions fail to load', async () => {
    getAllTransactions.mockRejectedValue(new Error('offline'));
    renderDialog();
    await toPreview(csv(['2026-12-01,Coffee,-4.50']));
    expect(screen.getByText(/duplicates aren.t flagged/)).toBeVisible();
    expect(checkbox('Coffee')).toBeChecked();
  });

  it('blocks more than 500 selected rows', async () => {
    renderDialog();
    const lines = Array.from(
      { length: 501 },
      (_, i) => `2026-12-01,Shop ${i},-1`
    );
    await toPreview(csv(lines));
    expect(screen.getByText(/Import at most 500 rows at a time/)).toBeVisible();
    fireEvent.click(checkbox('Shop 0'));
    expect(
      screen.queryByText(/Import at most 500 rows at a time/)
    ).not.toBeInTheDocument();
  });

  it('re-applies a mapping saved for the same header', async () => {
    const header = 'Booked,Memo,Out,In';
    storage.getItem.mockImplementation((key: string) =>
      key === `csv-import-mapping:${headerKey(['Booked', 'Memo', 'Out', 'In'])}`
        ? JSON.stringify({
            date: 0,
            description: 1,
            amountMode: 'debit-credit',
            amount: -1,
            debit: 2,
            credit: 3,
            expensesPositive: false,
            dateFormat: 'mdy',
            decimalComma: true,
          })
        : null
    );
    renderDialog();
    await uploadAndMap(csv(['12/01/2026,Coffee,"4,50",'], header));
    expect(
      await screen.findByText(/Using the columns you chose last time/)
    ).toBeVisible();
    expect(screen.getByLabelText('Money out (debit) column')).toHaveTextContent(
      'Out'
    );
    expect(screen.getByLabelText('Date format')).toHaveTextContent(
      'Month first'
    );
    expect(screen.getByLabelText('Decimal comma (1.234,56)')).toBeChecked();
  });

  it('re-detects the date format when the date column is picked', async () => {
    renderDialog();
    await uploadAndMap(
      csv(
        ['Coffee,12/25/2026,-4.50', 'Tea,12/01/2026,-3'],
        'Thing,Booked,Value'
      )
    );
    expect(screen.queryByLabelText('Date format')).not.toBeInTheDocument();
    chooseOption(screen.getByLabelText('Date column'), 'Booked');
    expect(screen.getByLabelText('Date format')).toHaveTextContent(
      'Month first'
    );
    chooseOption(screen.getByLabelText('Description column'), 'Thing');
    chooseOption(screen.getByLabelText('Amount column'), 'Value');
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    await screen.findByRole('button', { name: /^Import/ });
    expect(screen.getByText('Dec 25, 2026')).toBeVisible();
    expect(screen.getByText('Dec 1, 2026')).toBeVisible();
  });

  it('shows body-level 400 errors above the preview', async () => {
    importTransactions.mockRejectedValue(
      new ImportServiceError('Validation error', 400, [
        { index: null, field: 'rows', message: 'At most 500 rows per import' },
      ])
    );
    renderDialog([
      {
        name: 'Coffee',
        amount: 3,
        category_id: 'food',
        date: '2026-11-01T12:00:00.000Z',
      },
    ]);
    await toPreview(csv(['2026-12-01,Coffee,-4.50']));
    fireEvent.click(screen.getByRole('button', { name: 'Import 1 row' }));
    expect(
      await screen.findByText('At most 500 rows per import')
    ).toBeVisible();
    expect(checkbox('Coffee')).toBeChecked();
  });

  it('retries the same body after a network error', async () => {
    importTransactions
      .mockRejectedValueOnce(new ImportServiceError('Network Error'))
      .mockResolvedValueOnce({
        imported: 1,
        skipped_duplicates: [],
        transactions: [],
      });
    renderDialog([
      {
        name: 'Coffee',
        amount: 3,
        category_id: 'food',
        date: '2026-11-01T12:00:00.000Z',
      },
    ]);
    await toPreview(csv(['2026-12-01,Coffee,-4.50']));
    fireEvent.click(screen.getByRole('button', { name: 'Import 1 row' }));
    expect(await screen.findByText('Network Error')).toBeVisible();
    expect(screen.getByText(/Check your connection/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByText('Imported 1, skipped 0 duplicates.')
    ).toBeVisible();
    expect(importTransactions.mock.calls[1][0]).toEqual(
      importTransactions.mock.calls[0][0]
    );
  });

  it('maps 400 row errors back onto preview rows by index', async () => {
    importTransactions.mockRejectedValue(
      new ImportServiceError('Validation error', 400, [
        {
          index: 1,
          field: 'category_id',
          message: 'Invalid category ID or category does not belong to user',
        },
      ])
    );
    renderDialog([
      {
        name: 'Coffee',
        amount: 3,
        category_id: 'food',
        date: '2026-11-01T12:00:00.000Z',
      },
      {
        name: 'Tea',
        amount: 3,
        category_id: 'food',
        date: '2026-11-01T12:00:00.000Z',
      },
    ]);
    await toPreview(
      csv([
        '2026-12-01,Coffee,-4.50',
        '2026-12-02,Salary,10',
        '2026-12-03,Tea,-2',
      ])
    );
    fireEvent.click(screen.getByRole('button', { name: 'Import 2 rows' }));
    expect(
      await screen.findByText(
        'Invalid category ID or category does not belong to user'
      )
    ).toBeVisible();
    // Index 1 of the sent rows is "Tea" (the income row wasn't sent).
    const teaRow = checkbox('Tea').closest('tr')!;
    expect(teaRow).toHaveTextContent('Invalid category ID');
    expect(screen.getByText(/Nothing was imported/)).toBeVisible();
    chooseOption(categorySelect('Tea'), 'Travel');
    expect(teaRow).not.toHaveTextContent('Invalid category ID');
  });

  it('offers Retry with the same body after a partial 500', async () => {
    importTransactions
      .mockRejectedValueOnce(
        new ImportServiceError('Import failed part-way', 500, [], {
          imported: 50,
          not_written: 10,
        })
      )
      .mockResolvedValueOnce({
        imported: 10,
        skipped_duplicates: [{ index: 0, reason: 'already_imported' }],
        transactions: [],
      });
    renderDialog([
      {
        name: 'Coffee',
        amount: 3,
        category_id: 'food',
        date: '2026-11-01T12:00:00.000Z',
      },
    ]);
    await toPreview(csv(['2026-12-01,Coffee,-4.50']));
    fireEvent.click(screen.getByRole('button', { name: 'Import 1 row' }));
    expect(
      await screen.findByText(/Some rows were saved: at least 50/)
    ).toBeVisible();
    expect(mutate).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByText('Imported 10, skipped 1 duplicate.')
    ).toBeVisible();
    expect(importTransactions).toHaveBeenCalledTimes(2);
    expect(importTransactions.mock.calls[1][0]).toEqual(
      importTransactions.mock.calls[0][0]
    );
  });

  it.each([
    [409, 'An import is already in progress', /Wait for it to finish/],
    [429, 'Too many imports in a short time.', /Wait a minute/],
  ])('shows a %d with a retry hint', async (status, message, hint) => {
    importTransactions.mockRejectedValue(
      new ImportServiceError(message, status)
    );
    renderDialog([
      {
        name: 'Coffee',
        amount: 3,
        category_id: 'food',
        date: '2026-11-01T12:00:00.000Z',
      },
    ]);
    await toPreview(csv(['2026-12-01,Coffee,-4.50']));
    fireEvent.click(screen.getByRole('button', { name: 'Import 1 row' }));
    expect(await screen.findByText(message)).toBeVisible();
    expect(screen.getByText(hint)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled();
    expect(mutate).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Back to preview' })
      ).toBeEnabled()
    );
  });
});
