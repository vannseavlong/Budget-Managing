'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { useSWRConfig } from 'swr';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  CsvImportError,
  MAX_IMPORT_ROWS,
  buildImportBody,
  buildRows,
  checkFile,
  dayRange,
  detectDateFormat,
  guessDecimalComma,
  guessMapping,
  isMappingComplete,
  loadMapping,
  mapRowErrors,
  parseCsv,
  preparePreview,
  readFileText,
  saveMapping,
  type ColumnMapping,
  type DuplicateReason,
  type ImportBodyRow,
  type ImportRow,
  type KnownTransaction,
  type ParsedFile,
} from '@/lib/csv-import';
import { ImportServiceError, importTransactions } from '@/lib/import-service';
import { TransactionsService } from '@/lib/transactions-service';
import { MAX_RANGE_PAGES } from '@/hooks/useTransactionsInRange';
import { MappingStep } from './MappingStep';
import { PreviewStep, type ExistingCheck } from './PreviewStep';

type Step = 'upload' | 'map' | 'preview' | 'result';

type Outcome =
  | { kind: 'success'; imported: number; skipped: number }
  /** 500 after a partial write: retry the same body. */
  | { kind: 'partial'; imported: number; notWritten: number; message: string }
  /** 409, 429, a network error or timeout: retry the same body. */
  | { kind: 'retry'; message: string; hint: string };

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: { id: string; name: string }[];
  /** Transactions already loaded (category suggestions look at these too). */
  recentTransactions: KnownTransaction[];
}

/** Caches imported transactions show up in: Tracker, Dashboard, Planner, Summary. */
const isTransactionsKey = (key: unknown) =>
  Array.isArray(key) &&
  (key[0] === 'transactions' || key[0] === 'transactions-range');

/** Days before the file's first date searched for category suggestions. */
const SUGGESTION_LOOKBACK_DAYS = 180;

function dateFormatOf(file: ParsedFile, column: number) {
  return detectDateFormat(column >= 0 ? file.rows.map((r) => r[column]) : []);
}

/** Decimal-comma guess from the amount columns; null when none is picked. */
function decimalCommaOf(file: ParsedFile, m: ColumnMapping): boolean | null {
  const columns = (
    m.amountMode === 'signed' ? [m.amount] : [m.debit, m.credit]
  ).filter((c) => c >= 0);
  if (columns.length === 0) return null;
  return guessDecimalComma(file.rows.flatMap((r) => columns.map((c) => r[c])));
}

/** Local midnight of `day` shifted by `offset` days, as ISO. */
function dayBoundary(day: string, offset: number, endOfDay = false): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = endOfDay
    ? new Date(y, m - 1, d + offset, 23, 59, 59, 999)
    : new Date(y, m - 1, d + offset);
  return date.toISOString();
}

function retryHint(status: number | undefined): string {
  if (status === 409) return 'Wait for it to finish, then try again.';
  if (status === 429) return 'Wait a minute, then try again.';
  return 'Check your connection and try again. Rows already saved are skipped.';
}

export function ImportDialog({
  open,
  onOpenChange,
  categories,
  recentTransactions,
}: ImportDialogProps) {
  const { mutate } = useSWRConfig();
  const [step, setStep] = useState<Step>('upload');
  const [fileError, setFileError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [file, setFile] = useState<ParsedFile | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [savedMappingUsed, setSavedMappingUsed] = useState(false);
  const [dateInfo, setDateInfo] = useState({
    numeric: false,
    ambiguous: false,
  });

  const [rows, setRows] = useState<ImportRow[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [selected, setSelected] = useState<Record<number, boolean>>({});
  const [categoryOf, setCategoryOf] = useState<Record<number, string>>({});
  const [duplicates, setDuplicates] = useState<Map<number, DuplicateReason>>(
    new Map()
  );
  const [existingCheck, setExistingCheck] = useState<ExistingCheck>('ok');
  const [serverErrors, setServerErrors] = useState<Record<number, string>>({});
  const [generalErrors, setGeneralErrors] = useState<string[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const lastBody = useRef<{ rows: ImportBodyRow[]; ids: number[] } | null>(
    null
  );
  // Ignores a preview load that finishes after the dialog moved on.
  const prepareRun = useRef(0);

  const reset = () => {
    prepareRun.current++;
    setStep('upload');
    setFileError(null);
    setReading(false);
    setFile(null);
    setMapping(null);
    setSavedMappingUsed(false);
    setRows([]);
    setPreparing(false);
    setSelected({});
    setCategoryOf({});
    setDuplicates(new Map());
    setExistingCheck('ok');
    setServerErrors({});
    setGeneralErrors([]);
    setSubmitting(false);
    setOutcome(null);
    lastBody.current = null;
  };

  const handleOpenChange = (next: boolean) => {
    if (!next && submitting) return;
    if (!next) reset();
    onOpenChange(next);
  };

  const refreshTransactions = useCallback(
    () => void mutate(isTransactionsKey),
    [mutate]
  );

  // ------------------------------------------------------------ upload ---

  const handleFile = async (picked: File | undefined) => {
    // Any read still running belongs to an earlier pick.
    const run = ++prepareRun.current;
    setFileError(null);
    setReading(false);
    if (!picked) return;
    const problem = checkFile(picked);
    if (problem) {
      setFileError(problem);
      return;
    }
    setReading(true);
    try {
      const text = await readFileText(picked);
      // Closed (or another file picked) while reading.
      if (run !== prepareRun.current) return;
      const parsed = parseCsv(text);
      const saved = loadMapping(parsed.header);
      const guess = guessMapping(parsed.header);
      const base = saved ?? guess;
      const detected = dateFormatOf(parsed, base.date);
      setDateInfo(detected);
      if (!saved) {
        guess.dateFormat = detected.format;
        guess.decimalComma = decimalCommaOf(parsed, guess) ?? false;
      }
      setFile(parsed);
      setMapping(base);
      setSavedMappingUsed(Boolean(saved));
      setStep('map');
    } catch (error) {
      if (run !== prepareRun.current) return;
      setFileError(
        error instanceof CsvImportError
          ? error.message
          : "Couldn't read this file. Check it is a CSV or TSV export."
      );
    } finally {
      if (run === prepareRun.current) setReading(false);
    }
  };

  /**
   * A new date column re-detects the date format; new amount columns
   * re-guess the decimal comma. Other edits are taken as they are.
   */
  const handleMappingChange = (next: ColumnMapping) => {
    if (!file || !mapping) return;
    let updated = next;
    if (next.date !== mapping.date) {
      const detected = dateFormatOf(file, next.date);
      setDateInfo(detected);
      updated = { ...updated, dateFormat: detected.format };
    }
    if (
      next.amountMode !== mapping.amountMode ||
      next.amount !== mapping.amount ||
      next.debit !== mapping.debit ||
      next.credit !== mapping.credit
    ) {
      const guess = decimalCommaOf(file, next);
      if (guess !== null) updated = { ...updated, decimalComma: guess };
    }
    setMapping(updated);
  };

  // ----------------------------------------------------------- preview ---

  const goToPreview = async () => {
    if (!file || !mapping || !isMappingComplete(mapping)) return;
    saveMapping(file.header, mapping);
    const built = buildRows(file, mapping);
    const run = ++prepareRun.current;
    setRows(built);
    setServerErrors({});
    setGeneralErrors([]);
    setStep('preview');
    setPreparing(true);

    let known: KnownTransaction[] = recentTransactions;
    let check: ExistingCheck = 'ok';
    const range = dayRange(built);
    if (range) {
      try {
        // The file's dates (±1 day) for duplicates, plus a lookback before
        // them for category suggestions. Newest first, so a page cap cuts
        // the lookback before the file's own dates.
        const dupesFrom = dayBoundary(range.from, -1);
        const { transactions, complete } =
          await TransactionsService.getAllTransactions(
            {
              date_from: dayBoundary(range.from, -SUGGESTION_LOOKBACK_DAYS),
              date_to: dayBoundary(range.to, 1, true),
              per_page: 500,
            },
            MAX_RANGE_PAGES
          );
        known = [...transactions, ...recentTransactions];
        const oldest = transactions[transactions.length - 1]?.date;
        if (
          !complete &&
          (!oldest || Date.parse(oldest) > Date.parse(dupesFrom))
        ) {
          check = 'incomplete';
        }
      } catch {
        check = 'failed';
      }
    }
    if (run !== prepareRun.current) return;
    const state = preparePreview(
      built,
      known,
      new Set(categories.map((c) => c.id))
    );
    setDuplicates(state.duplicates);
    setSelected(state.selected);
    setCategoryOf(state.categoryOf);
    setExistingCheck(check);
    setPreparing(false);
  };

  const clearServerError = (id: number) =>
    setServerErrors((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });

  const body = useMemo(
    () => buildImportBody(rows, selected, categoryOf),
    [rows, selected, categoryOf]
  );
  const selectedCount = body.rows.length + body.missingCategory;

  // ------------------------------------------------------------ submit ---

  const send = async (payload: { rows: ImportBodyRow[]; ids: number[] }) => {
    lastBody.current = payload;
    setSubmitting(true);
    try {
      const result = await importTransactions(payload.rows);
      if (result.imported > 0) refreshTransactions();
      setOutcome({
        kind: 'success',
        imported: result.imported,
        skipped: result.skipped_duplicates.length,
      });
      setStep('result');
    } catch (error) {
      const err =
        error instanceof ImportServiceError
          ? error
          : new ImportServiceError(
              error instanceof Error ? error.message : 'Import failed'
            );
      if (err.status === 400) {
        const mapped = mapRowErrors(err.rowErrors, payload.ids);
        setServerErrors(mapped.byRow);
        setGeneralErrors(
          mapped.general.length > 0 || Object.keys(mapped.byRow).length > 0
            ? mapped.general
            : [err.message]
        );
        setOutcome(null);
        setStep('preview');
      } else if (err.partial) {
        if (err.partial.imported > 0) refreshTransactions();
        setOutcome({
          kind: 'partial',
          imported: err.partial.imported,
          notWritten: err.partial.not_written,
          message: err.message,
        });
        setStep('result');
      } else {
        setOutcome({
          kind: 'retry',
          message: err.message,
          hint: retryHint(err.status),
        });
        setStep('result');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleImport = () => {
    if (body.rows.length === 0 || body.missingCategory > 0) return;
    if (body.rows.length > MAX_IMPORT_ROWS) return;
    setGeneralErrors([]);
    void send({ rows: body.rows, ids: body.ids });
  };

  const handleRetry = () => {
    if (lastBody.current) void send(lastBody.current);
  };

  // ------------------------------------------------------------ render ---

  const importBlocked =
    preparing ||
    submitting ||
    body.rows.length === 0 ||
    body.missingCategory > 0 ||
    selectedCount > MAX_IMPORT_ROWS;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className={step === 'preview' || step === 'map' ? 'sm:max-w-4xl' : ''}
      >
        <DialogHeader>
          <DialogTitle>Import CSV</DialogTitle>
          <DialogDescription>
            {step === 'upload' &&
              'Pick a bank statement (.csv or .tsv, up to 2 MB). It is read on this device; only the rows you import are sent.'}
            {step === 'map' && 'Tell us which column is which.'}
            {step === 'preview' &&
              'Check the rows, pick categories, then import. Only expenses are imported.'}
            {step === 'result' && 'Import finished.'}
          </DialogDescription>
        </DialogHeader>

        {step === 'upload' && (
          <div className="space-y-2">
            <label htmlFor="import-file" className="text-sm font-medium">
              Statement file
            </label>
            <input
              id="import-file"
              type="file"
              accept=".csv,.tsv,text/csv,text/tab-separated-values"
              disabled={reading}
              onChange={(e) => {
                void handleFile(e.target.files?.[0]);
                e.target.value = '';
              }}
              aria-describedby={fileError ? 'import-file-error' : undefined}
              className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-1.5 file:text-sm file:font-medium"
            />
            {reading && (
              <p className="text-sm text-muted-foreground">Reading file…</p>
            )}
            {fileError && (
              <p
                id="import-file-error"
                role="alert"
                className="text-sm text-red-600 dark:text-red-400"
              >
                {fileError}
              </p>
            )}
          </div>
        )}

        {step === 'map' && file && mapping && (
          <MappingStep
            file={file}
            mapping={mapping}
            onChange={handleMappingChange}
            numericDates={dateInfo.numeric}
            ambiguousDates={dateInfo.ambiguous}
            savedMappingUsed={savedMappingUsed}
          />
        )}

        {step === 'preview' &&
          (preparing ? (
            <p className="text-sm text-muted-foreground" aria-live="polite">
              Checking for duplicates…
            </p>
          ) : (
            <div className="min-w-0 space-y-3">
              {generalErrors.length > 0 && (
                <div
                  role="alert"
                  className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300"
                >
                  {generalErrors.map((m) => (
                    <p key={m}>{m}</p>
                  ))}
                </div>
              )}
              {Object.keys(serverErrors).length > 0 && (
                <p
                  role="alert"
                  className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300"
                >
                  Nothing was imported. Fix or unselect the rows marked below.
                </p>
              )}
              <PreviewStep
                rows={rows}
                selected={selected}
                categoryOf={categoryOf}
                duplicates={duplicates}
                serverErrors={serverErrors}
                categories={categories}
                existingCheck={existingCheck}
                disabled={submitting}
                onToggle={(id, checked) => {
                  setSelected((prev) => ({ ...prev, [id]: checked }));
                  clearServerError(id);
                }}
                onCategory={(id, categoryId) => {
                  setCategoryOf((prev) => ({ ...prev, [id]: categoryId }));
                  clearServerError(id);
                }}
                onSetUnset={(categoryId) => {
                  const ids = rows
                    .filter((r) => r.kind === 'expense' && !categoryOf[r.id])
                    .map((r) => r.id);
                  setCategoryOf((prev) => {
                    const next = { ...prev };
                    for (const id of ids) if (!next[id]) next[id] = categoryId;
                    return next;
                  });
                  setServerErrors((prev) => {
                    const next = { ...prev };
                    for (const id of ids) delete next[id];
                    return next;
                  });
                }}
              />
              {body.missingCategory > 0 && (
                <p className="text-sm text-red-600 dark:text-red-400">
                  {body.missingCategory} selected row
                  {body.missingCategory === 1 ? ' needs' : 's need'} a category.
                </p>
              )}
            </div>
          ))}

        {step === 'result' && outcome && (
          <div className="space-y-2" aria-live="polite">
            {outcome.kind === 'success' && (
              <p className="text-base font-medium">
                Imported {outcome.imported}, skipped {outcome.skipped} duplicate
                {outcome.skipped === 1 ? '' : 's'}.
              </p>
            )}
            {outcome.kind === 'partial' && (
              <div role="alert" className="space-y-1">
                <p className="font-medium">
                  Some rows were saved: at least {outcome.imported}.{' '}
                  {outcome.notWritten} weren&apos;t written.
                </p>
                <p className="text-sm text-muted-foreground">
                  Retry sends the same rows; the ones already saved are skipped.
                </p>
              </div>
            )}
            {outcome.kind === 'retry' && (
              <div role="alert" className="space-y-1">
                <p className="font-medium">{outcome.message}</p>
                <p className="text-sm text-muted-foreground">{outcome.hint}</p>
              </div>
            )}
          </div>
        )}

        <DialogFooter className="gap-2">
          {step === 'map' && (
            <>
              <Button variant="outline" onClick={reset}>
                Choose another file
              </Button>
              <Button
                onClick={() => void goToPreview()}
                disabled={!mapping || !isMappingComplete(mapping)}
              >
                Preview
              </Button>
            </>
          )}
          {step === 'preview' && (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  prepareRun.current++;
                  setPreparing(false);
                  setStep('map');
                }}
                disabled={submitting}
              >
                Back
              </Button>
              <Button
                onClick={handleImport}
                disabled={importBlocked}
                loading={submitting}
              >
                {submitting
                  ? 'Importing…'
                  : `Import ${selectedCount} row${selectedCount === 1 ? '' : 's'}`}
              </Button>
            </>
          )}
          {step === 'result' && outcome && (
            <>
              {outcome.kind !== 'success' && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setOutcome(null);
                    setStep('preview');
                  }}
                  disabled={submitting}
                >
                  Back to preview
                </Button>
              )}
              {outcome.kind !== 'success' && (
                <Button
                  onClick={handleRetry}
                  loading={submitting}
                  disabled={submitting}
                >
                  Retry
                </Button>
              )}
              {outcome.kind === 'success' && (
                <Button onClick={() => handleOpenChange(false)}>Done</Button>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default ImportDialog;
