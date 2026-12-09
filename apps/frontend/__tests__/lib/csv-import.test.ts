import {
  MAX_FILE_BYTES,
  MAX_FILE_ROWS,
  buildImportBody,
  buildRows,
  checkFile,
  dayRange,
  dedupeKey,
  detectDateFormat,
  detectHeaderRow,
  flagDuplicates,
  guessDecimalComma,
  guessMapping,
  headerKey,
  isMappingComplete,
  loadMapping,
  mapRowErrors,
  normaliseName,
  parseAmountCell,
  parseCsv,
  parseDate,
  preparePreview,
  saveMapping,
  type ColumnMapping,
  type ImportRow,
  type KnownTransaction,
} from '../../lib/csv-import';

const NOW = new Date(2026, 11, 9, 12);

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

const signed = (over: Partial<ColumnMapping> = {}): ColumnMapping => ({
  date: 0,
  description: 1,
  amountMode: 'signed',
  amount: 2,
  debit: -1,
  credit: -1,
  expensesPositive: false,
  dateFormat: 'dmy',
  decimalComma: false,
  ...over,
});

function fileOf(rows: string[][]) {
  return {
    header: ['Date', 'Description', 'Amount', 'Extra'].slice(
      0,
      rows[0]?.length ?? 3
    ),
    hasHeader: true,
    rows,
    lineNumbers: rows.map((_, i) => i + 2),
  };
}

describe('checkFile', () => {
  it('accepts .csv and .tsv files up to 2 MB', () => {
    expect(checkFile({ name: 'statement.CSV', size: 10 })).toBeNull();
    expect(checkFile({ name: 'export.tsv', size: MAX_FILE_BYTES })).toBeNull();
  });

  it('refuses other types, empty and oversized files', () => {
    expect(checkFile({ name: 'statement.xlsx', size: 10 })).toMatch(
      /\.csv or \.tsv/
    );
    expect(checkFile({ name: 'a.pdf', size: 10 })).toMatch(/\.csv/);
    expect(checkFile({ name: 'a.csv', size: 0 })).toMatch(/empty/);
    expect(checkFile({ name: 'a.csv', size: MAX_FILE_BYTES + 1 })).toMatch(
      /2 MB/
    );
  });
});

describe('detectHeaderRow', () => {
  it('finds the header below a preamble', () => {
    const rows = [
      ['Account statement'],
      ['Account', '12345678'],
      ['Date', 'Description', 'Amount'],
      ['01/12/2026', 'Coffee', '-4.50'],
    ];
    expect(detectHeaderRow(rows)).toBe(2);
    // A text-only preamble row is passed over for the later header.
    expect(
      detectHeaderRow([
        ['Account name', 'My Checking'],
        ['Account', '12345678'],
        ['Date', 'Description', 'Amount'],
        ['2026-12-01', 'Coffee', '-4.50'],
      ])
    ).toBe(2);
    expect(
      detectHeaderRow([['Statement'], ['Date', 'Details', 'Amount', 'Balance']])
    ).toBe(1);
  });

  it('keeps the header above pending rows with a blank date', () => {
    expect(
      detectHeaderRow([
        ['Date', 'Description', 'Category', 'Amount'],
        ['', 'Pending Coffee', 'Food', '-4'],
        ['', 'Pending Taxi', 'Travel', '-9'],
        ['01/12/2026', 'Coffee', 'Food', '-4'],
      ])
    ).toBe(0);
  });

  it('skips a preamble line that has a date in it', () => {
    expect(
      detectHeaderRow([
        ['Account name', 'My Checking'],
        ['Statement date', '09/12/2026'],
        ['Date', 'Description', 'Amount'],
        ['01/12/2026', 'Coffee', '-4.50'],
      ])
    ).toBe(2);
  });

  it('keeps the first header when dates are not recognised', () => {
    expect(
      detectHeaderRow([
        ['Date', 'Description', 'Category', 'Amount'],
        ['Dec 1 2026', 'Coffee', 'Food', '-4'],
        ['Dec 2 2026', 'Tea', 'Food', '-3'],
      ])
    ).toBe(0);
  });

  it('returns -1 when the file starts with data', () => {
    expect(
      detectHeaderRow([
        ['2026-12-01', 'Coffee', '-4.50'],
        ['2026-12-02', 'Tea', '-3.00'],
      ])
    ).toBe(-1);
  });

  it('does not take a DD-Mon-YYYY data row for a header', () => {
    expect(
      detectHeaderRow([
        ['01-Dec-2026', 'Coffee', '-4.50'],
        ['02-Dec-2026', 'Tea', '-3.00'],
      ])
    ).toBe(-1);
  });
});

describe('parseCsv', () => {
  it('parses a comma file with a header', () => {
    const file = parseCsv(
      'Date,Description,Amount\n2026-12-01,"Coffee, large",-4.50\n2026-12-02,Tea,-3\n'
    );
    expect(file.header).toEqual(['Date', 'Description', 'Amount']);
    expect(file.hasHeader).toBe(true);
    expect(file.rows).toEqual([
      ['2026-12-01', 'Coffee, large', '-4.50'],
      ['2026-12-02', 'Tea', '-3'],
    ]);
  });

  it('auto-detects tab and semicolon delimiters and strips a BOM', () => {
    const tsv = parseCsv('﻿Date\tDetails\tAmount\n01/12/2026\tBus\t-2');
    expect(tsv.header).toEqual(['Date', 'Details', 'Amount']);
    expect(tsv.rows[0]).toEqual(['01/12/2026', 'Bus', '-2']);
    const semi = parseCsv('Datum;Omschrijving;Bedrag\n01-12-2026;Bus;-2,50');
    expect(semi.rows[0]).toEqual(['01-12-2026', 'Bus', '-2,50']);
  });

  it('names columns when there is no header and pads short rows', () => {
    const file = parseCsv('2026-12-01,Coffee,-4.50\n2026-12-02,Tea');
    expect(file.hasHeader).toBe(false);
    expect(file.header).toEqual(['Column 1', 'Column 2', 'Column 3']);
    expect(file.rows[1]).toEqual(['2026-12-02', 'Tea', '']);
  });

  it('skips a preamble above the header', () => {
    const file = parseCsv(
      'Account name,My Checking\nAccount,12345678\n\nDate,Description,Amount\n01/12/2026,Coffee,-4.50'
    );
    expect(file.header).toEqual(['Date', 'Description', 'Amount']);
    expect(file.rows).toEqual([['01/12/2026', 'Coffee', '-4.50']]);
  });

  it('refuses files with too many columns', () => {
    const wide = Array.from({ length: 51 }, (_, i) => `c${i}`).join(',');
    expect(() => parseCsv(`${wide}\n2026-12-01,${wide}`)).toThrow(
      /more than 50 columns/
    );
  });

  it('refuses binary, empty, header-only, one-column and too-long files', () => {
    expect(() => parseCsv('a\u0000b')).toThrow(/text CSV/);
    expect(() => parseCsv('\n\n')).toThrow(/no rows/);
    expect(() => parseCsv('Date,Description,Amount\n')).toThrow(
      /no transactions/
    );
    expect(() => parseCsv('just\none\ncolumn')).toThrow(/one column/);
    const many = ['Date,Description,Amount'];
    for (let i = 0; i <= MAX_FILE_ROWS; i++) many.push(`2026-12-01,X${i},-1`);
    expect(() => parseCsv(many.join('\n'))).toThrow(/more than 2,000 rows/);
  });
});

describe('parseDate', () => {
  it('reads ISO dates whatever the format', () => {
    expect(parseDate('2026-12-01', 'mdy')).toBe('2026-12-01');
    expect(parseDate('2026/3/4', 'dmy')).toBe('2026-03-04');
    expect(parseDate('2026-12-01T10:30:00Z', 'dmy')).toBe('2026-12-01');
  });

  it('reads DD/MM/YYYY and MM/DD/YYYY as told', () => {
    expect(parseDate('03/04/2026', 'dmy')).toBe('2026-04-03');
    expect(parseDate('03/04/2026', 'mdy')).toBe('2026-03-04');
    expect(parseDate('31.12.2026', 'dmy')).toBe('2026-12-31');
    expect(parseDate('12-31-26', 'mdy')).toBe('2026-12-31');
  });

  it('reads DD-Mon-YYYY and full month names', () => {
    expect(parseDate('04-Mar-2026', 'mdy')).toBe('2026-03-04');
    expect(parseDate('4 March 2026', 'dmy')).toBe('2026-03-04');
    expect(parseDate('15 Sept 2026', 'dmy')).toBe('2026-09-15');
    expect(parseDate('4-mar-26', 'dmy')).toBe('2026-03-04');
  });

  it('rejects impossible and unknown dates', () => {
    expect(parseDate('31/02/2026', 'dmy')).toBeNull();
    expect(parseDate('13/13/2026', 'mdy')).toBeNull();
    expect(parseDate('04-Foo-2026', 'dmy')).toBeNull();
    expect(parseDate('04-Mayday-2026', 'dmy')).toBeNull();
    expect(parseDate('yesterday', 'dmy')).toBeNull();
    expect(parseDate('', 'dmy')).toBeNull();
  });
});

describe('detectDateFormat', () => {
  it('takes the format from the first unambiguous date', () => {
    expect(detectDateFormat(['01/02/2026', '25/02/2026'])).toEqual({
      format: 'dmy',
      ambiguous: false,
      numeric: true,
    });
    expect(detectDateFormat(['01/02/2026', '02/25/2026'])).toEqual({
      format: 'mdy',
      ambiguous: false,
      numeric: true,
    });
  });

  it('flags all-ambiguous numeric dates and ignores non-numeric ones', () => {
    expect(detectDateFormat(['01/02/2026', '03/04/2026']).ambiguous).toBe(true);
    expect(detectDateFormat(['2026-12-01', '01-Dec-2026'])).toEqual({
      format: 'dmy',
      ambiguous: false,
      numeric: false,
    });
  });
});

describe('parseAmountCell', () => {
  it.each([
    ['-4.50', -4.5],
    ['4.50', 4.5],
    ['+4.50', 4.5],
    ['1,234.56', 1234.56],
    ['$1,234.56', 1234.56],
    ['-$12.50', -12.5],
    ['$-12.50', -12.5],
    ['(12.50)', -12.5],
    ['($1,000.00)', -1000],
    ['12.50-', -12.5],
    ['−12.50', -12.5],
    ['USD 12', 12],
    ['12.00 EUR', 12],
    ['€ 9.99', 9.99],
    ["1'234.50", 1234.5],
    ['1 234.50', 1234.5],
    ['.5', 0.5],
  ])('%s → %d', (input, expected) => {
    expect(parseAmountCell(input, false)).toBe(expected);
  });

  it('reads a decimal comma when asked', () => {
    expect(parseAmountCell('1.234,56', true)).toBe(1234.56);
    expect(parseAmountCell('-12,50 €', true)).toBe(-12.5);
    expect(parseAmountCell('(1.000,00)', true)).toBe(-1000);
    // Without the option, the comma is a thousands separator.
    expect(parseAmountCell('12,50', false)).toBe(1250);
  });

  it('reads DR / CR suffixes', () => {
    expect(parseAmountCell('12.50 DR', false)).toBe(-12.5);
    expect(parseAmountCell('12.50DR', false)).toBe(-12.5);
    expect(parseAmountCell('$1,000.00 CR', false)).toBe(1000);
    expect(parseAmountCell('-12.50 DR', false)).toBeNull();
    expect(parseAmountCell('DR 12.50', false)).toBe(-12.5);
    expect(parseAmountCell('CR $5', false)).toBe(5);
    expect(parseAmountCell('USD 12', false)).toBe(12);
  });

  it('rejects repeated signs', () => {
    expect(parseAmountCell('--5', false)).toBeNull();
    expect(parseAmountCell('(-5)', false)).toBeNull();
    expect(parseAmountCell('-$-5', false)).toBeNull();
    expect(parseAmountCell('+-5', false)).toBeNull();
  });

  it('returns null for empty and non-numbers', () => {
    expect(parseAmountCell('', false)).toBeNull();
    expect(parseAmountCell('abc', false)).toBeNull();
    expect(parseAmountCell('1.2.3', false)).toBeNull();
    expect(parseAmountCell('=1+2', false)).toBeNull();
  });

  it('guesses the decimal comma from the values', () => {
    expect(guessDecimalComma(['-12,50', '1.234,56', '3'])).toBe(true);
    expect(guessDecimalComma(['-12.50', '1,234.56'])).toBe(false);
  });
});

describe('mapping', () => {
  it('guesses signed and debit/credit layouts from the header', () => {
    expect(guessMapping(['Date', 'Description', 'Amount'])).toMatchObject({
      date: 0,
      description: 1,
      amountMode: 'signed',
      amount: 2,
    });
    expect(
      guessMapping(['Posted Date', 'Payee', 'Debit', 'Credit', 'Balance'])
    ).toMatchObject({
      date: 0,
      description: 1,
      amountMode: 'debit-credit',
      debit: 2,
      credit: 3,
    });
  });

  it('is complete only with every needed column', () => {
    expect(isMappingComplete(signed())).toBe(true);
    expect(isMappingComplete(signed({ amount: -1 }))).toBe(false);
    expect(isMappingComplete(signed({ date: -1 }))).toBe(false);
    const dc = signed({ amountMode: 'debit-credit', debit: 2, credit: 3 });
    expect(isMappingComplete(dc)).toBe(true);
    expect(isMappingComplete({ ...dc, credit: 2 })).toBe(false);
    expect(isMappingComplete(signed({ description: 0 }))).toBe(false);
    expect(isMappingComplete({ ...dc, debit: 1 })).toBe(false);
  });

  it('keys by the normalised header row', () => {
    expect(headerKey([' Date ', 'Description', 'AMOUNT  (USD)'])).toBe(
      'date|description|amount (usd)'
    );
  });

  it('saves a mapping and re-applies it for the same header', () => {
    const storage = memoryStorage();
    const mapping = signed({ expensesPositive: true, dateFormat: 'mdy' });
    saveMapping(['Date', 'Description', 'Amount'], mapping, storage);
    expect(loadMapping(['date', ' DESCRIPTION', 'Amount'], storage)).toEqual(
      mapping
    );
    expect(loadMapping(['Date', 'Memo', 'Amount'], storage)).toBeNull();
  });

  it('ignores a stored mapping that is broken or out of range', () => {
    const storage = memoryStorage();
    const header = ['Date', 'Description', 'Amount'];
    const key = `csv-import-mapping:${headerKey(header)}`;
    storage.data.set(key, '{not json');
    expect(loadMapping(header, storage)).toBeNull();
    storage.data.set(key, JSON.stringify(signed({ amount: 7 })));
    expect(loadMapping(header, storage)).toBeNull();
    storage.data.set(
      key,
      JSON.stringify({ ...signed(), dateFormat: '<script>' })
    );
    expect(loadMapping(header, storage)).toBeNull();
  });
});

describe('buildRows', () => {
  it('treats negatives as expenses and positives as income (signed)', () => {
    const rows = buildRows(
      fileOf([
        ['2026-12-01', 'Coffee', '-4.50'],
        ['2026-12-02', 'Salary', '2000'],
      ]),
      signed(),
      NOW
    );
    expect(rows[0]).toMatchObject({
      kind: 'expense',
      date: '2026-12-01',
      description: 'Coffee',
      amount: 4.5,
      line: 2,
    });
    expect(rows[1]).toMatchObject({ kind: 'income', amount: 2000 });
  });

  it('flips the sign when the bank shows expenses as positive', () => {
    const rows = buildRows(
      fileOf([
        ['2026-12-01', 'Coffee', '4.50'],
        ['2026-12-02', 'Refund', '-10'],
      ]),
      signed({ expensesPositive: true }),
      NOW
    );
    expect(rows.map((r) => r.kind)).toEqual(['expense', 'income']);
  });

  it('reads debit / credit columns', () => {
    const file = {
      header: ['Date', 'Description', 'Debit', 'Credit'],
      hasHeader: true,
      rows: [
        ['01/12/2026', 'Coffee', '4.50', ''],
        ['02/12/2026', 'Salary', '', '2,000.00'],
        ['03/12/2026', 'Fee', '-1.00', '0'],
        ['04/12/2026', 'Nothing', '', ''],
        ['05/12/2026', 'Weird', 'abc', ''],
      ],
      lineNumbers: [2, 3, 4, 5, 6],
    };
    const rows = buildRows(
      file,
      signed({ amountMode: 'debit-credit', amount: -1, debit: 2, credit: 3 }),
      NOW
    );
    expect(rows[0]).toMatchObject({
      kind: 'expense',
      date: '2026-12-01',
      amount: 4.5,
    });
    expect(rows[1]).toMatchObject({ kind: 'income', amount: 2000 });
    expect(rows[2]).toMatchObject({ kind: 'expense', amount: 1 });
    expect(rows[3]).toMatchObject({ kind: 'error', error: 'No amount' });
    expect(rows[4]).toMatchObject({
      kind: 'error',
      error: 'Amount not recognised',
    });
  });

  it('marks rows whose date or amount fails as errors', () => {
    const rows = buildRows(
      fileOf([
        ['31/02/2026', 'Bad date', '-1'],
        ['', 'No date', '-1'],
        ['2026-12-01', 'Bad amount', 'n/a'],
        ['2026-12-01', '', '-1'],
        ['2026-12-01', 'Zero', '-0.001'],
        ['1969-12-31', 'Old', '-1'],
        ['2030-01-01', 'Future', '-1'],
        ['2026-12-01', 'Huge', '-2000000000'],
      ]),
      signed(),
      NOW
    );
    expect(rows.map((r) => r.error)).toEqual([
      'Date not recognised',
      'No date',
      'Amount not recognised',
      'No description',
      'Amount is zero',
      'Date out of range',
      'Date out of range',
      'Amount too large',
    ]);
  });

  it('rounds to cents, collapses spaces and caps the name at 200 chars', () => {
    const [row] = buildRows(
      fileOf([['2026-12-01', `  Big   ${'x'.repeat(300)}`, '-1.006']]),
      signed(),
      NOW
    );
    expect(row.amount).toBe(1.01);
    expect(row.description).toHaveLength(200);
    expect(row.description.startsWith('Big x')).toBe(true);
  });

  it('does not cut an emoji in half at the name cap', () => {
    const [row] = buildRows(
      fileOf([['2026-12-01', `${'x'.repeat(199)}\u{1F600}`, '-1']]),
      signed(),
      NOW
    );
    expect(row.description).toBe('x'.repeat(199));
  });
});

const expense = (
  id: number,
  date: string,
  description: string,
  amount: number
): ImportRow => ({
  id,
  line: id + 2,
  kind: 'expense',
  date,
  description,
  amount,
});

describe('duplicates and suggestions', () => {
  // Noon UTC: the same local day in every test timezone.
  const known: KnownTransaction[] = [
    {
      name: 'COFFEE  Shop',
      amount: 4.5,
      category_id: 'food',
      date: '2026-12-01T12:00:00.000Z',
    },
    {
      name: 'Coffee shop',
      amount: 3,
      category_id: 'old',
      date: '2026-11-01T12:00:00.000Z',
    },
    {
      name: 'Gym',
      amount: 30,
      category_id: 'deleted',
      date: '2026-11-15T12:00:00.000Z',
    },
  ];

  it('normalises names like the server', () => {
    expect(normaliseName('  Café   SHOP ')).toBe('café shop');
    expect(dedupeKey('2026-12-01', 4.5, 'Coffee')).toBe(
      '2026-12-01|450|coffee'
    );
  });

  it('flags rows matching an existing transaction or an earlier row', () => {
    const rows = [
      expense(0, '2026-12-01', 'coffee shop', 4.5),
      expense(1, '2026-12-02', 'Bus', 2),
      expense(2, '2026-12-02', ' BUS ', 2.0),
      expense(3, '2026-12-01', 'coffee shop', 4.51),
      {
        ...expense(4, '2026-12-01', 'coffee shop', 4.5),
        kind: 'income' as const,
      },
    ];
    const flags = flagDuplicates(rows, known);
    expect(flags.get(0)).toBe('existing');
    expect(flags.has(1)).toBe(false);
    expect(flags.get(2)).toBe('in_file');
    expect(flags.has(3)).toBe(false);
    expect(flags.has(4)).toBe(false);
  });

  it('prepares the selection: duplicates unchecked, newest category suggested', () => {
    const rows = [
      expense(0, '2026-12-01', 'coffee shop', 4.5),
      expense(1, '2026-12-05', 'Coffee Shop', 6),
      expense(2, '2026-12-05', 'Gym', 30),
      expense(3, '2026-12-06', 'Unknown', 1),
    ];
    const state = preparePreview(rows, known, new Set(['food', 'old']));
    expect(state.selected).toEqual({ 0: false, 1: true, 2: true, 3: true });
    expect(state.categoryOf).toEqual({ 0: 'food', 1: 'food' });
  });

  it('gives the expense date range', () => {
    expect(
      dayRange([
        expense(0, '2026-12-05', 'a', 1),
        expense(1, '2026-11-30', 'b', 1),
        { ...expense(2, '2020-01-01', 'c', 1), kind: 'income' },
      ])
    ).toEqual({ from: '2026-11-30', to: '2026-12-05' });
    expect(dayRange([])).toBeNull();
  });
});

describe('request body and error mapping', () => {
  const rows: ImportRow[] = [
    expense(0, '2026-12-01', 'A', 1),
    expense(1, '2026-12-02', 'B', 2),
    {
      id: 2,
      line: 4,
      kind: 'income',
      date: '2026-12-02',
      description: 'Pay',
      amount: 5,
    },
    expense(3, '2026-12-03', 'C', 3),
    expense(4, '2026-12-04', 'D', 4),
  ];

  it('sends only the checked expense rows with exactly the contract fields', () => {
    const body = buildImportBody(
      rows,
      { 0: true, 1: false, 2: true, 3: true, 4: true },
      { 0: 'c1', 3: 'c2' }
    );
    expect(body.rows).toEqual([
      { date: '2026-12-01', name: 'A', amount: 1, category_id: 'c1' },
      { date: '2026-12-03', name: 'C', amount: 3, category_id: 'c2' },
    ]);
    expect(body.ids).toEqual([0, 3]);
    expect(body.missingCategory).toBe(1);
  });

  it('maps a 400 back to preview rows by index', () => {
    const { byRow, general } = mapRowErrors(
      [
        { index: 1, field: 'category_id', message: 'Invalid category' },
        { index: 0, field: 'date', message: 'Bad date' },
        { index: 0, field: 'name', message: 'Second message ignored' },
        { index: null, field: 'rows', message: 'At most 500 rows' },
        { index: 9, field: 'x', message: 'Unknown row' },
      ],
      [0, 3]
    );
    expect(byRow).toEqual({ 3: 'Invalid category', 0: 'Bad date' });
    expect(general).toEqual(['At most 500 rows', 'Unknown row']);
  });
});
