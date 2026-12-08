/**
 * One-at-a-time guard for long bulk writes, keyed by sheet: while a key is
 * held, a second `tryStart` for it fails, and the caller answers 409 rather
 * than queueing (same convention as copyBudget). Requests can't pile up, and
 * a double submit can't read the sheet before the first one wrote.
 *
 * In-process only: it assumes the backend runs as a single instance.
 */
export class RunGuard {
  private readonly running = new Set<string>();

  /** Takes the key; false when a run for it is already in progress. */
  tryStart(key: string): boolean {
    if (this.running.has(key)) return false;
    this.running.add(key);
    return true;
  }

  isRunning(key: string): boolean {
    return this.running.has(key);
  }

  finish(key: string): void {
    this.running.delete(key);
  }
}
