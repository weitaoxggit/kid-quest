export type ScaffoldStage = 'retry' | 'highlight' | 'demo';

/**
 * Errorless learning scaffold:
 * 1st miss -> gentle bounce-back + replay audio ('retry')
 * 2nd miss -> glowing ring highlight + replay audio ('highlight')
 * 3rd+ miss -> animated pointing hand drag demonstration ('demo')
 */
export class Scaffold {
  private _misses = 0;

  get misses(): number {
    return this._misses;
  }

  get hadHint(): boolean {
    return this._misses >= 2;
  }

  miss(): ScaffoldStage {
    this._misses += 1;
    if (this._misses === 1) return 'retry';
    if (this._misses === 2) return 'highlight';
    return 'demo';
  }

  reset(): void {
    this._misses = 0;
  }
}

/**
 * Frame-stepped idle helper (no background setInterval drift; easy to pause and unit-test).
 */
export class IdleTimer {
  private elapsed = 0;
  private running = true;

  constructor(
    private readonly timeoutMs: number,
    private readonly onIdle: () => void
  ) {}

  poke(): void {
    this.elapsed = 0;
  }

  start(): void {
    this.elapsed = 0;
    this.running = true;
  }

  stop(): void {
    this.running = false;
    this.elapsed = 0;
  }

  step(dtMs: number): void {
    if (!this.running) return;
    this.elapsed += Math.max(0, dtMs);
    if (this.elapsed >= this.timeoutMs) {
      this.elapsed = 0;
      this.onIdle();
    }
  }
}
