/**
 * Stockfish (WASM, single-threaded lite) running in a Web Worker, wrapped with a
 * promise-based UCI interface. One engine instance is shared and requests are
 * serialised through a queue.
 */
export interface EngineLine {
  move: string;
  pv: string[];
  cp: number | null;
  mate: number | null;
  depth: number;
}

export function scoreOf(l: EngineLine | undefined): number {
  if (!l) return 0;
  if (l.mate !== null) return l.mate > 0 ? 100000 - l.mate * 100 : -100000 - l.mate * 100;
  return l.cp ?? 0;
}

type Job = { run: () => Promise<void> };

class StockfishEngine {
  private worker: Worker | null = null;
  private listeners: ((line: string) => void)[] = [];
  private queue: Job[] = [];
  private busy = false;
  private ready: Promise<void> | null = null;
  failed = false;

  init(): Promise<void> {
    if (this.ready) return this.ready;
    this.ready = new Promise<void>((resolve) => {
      try {
        const base = import.meta.env.BASE_URL ?? './';
        this.worker = new Worker(`${base}engine/stockfish-19-lite-single.js`);
        this.worker.onmessage = (e) => {
          const line = typeof e.data === 'string' ? e.data : String(e.data);
          for (const l of [...this.listeners]) l(line);
        };
        this.worker.onerror = (ev) => {
          ev.preventDefault?.();
          this.restart();
          resolve();
        };
        const done = this.waitFor((l) => l === 'uciok');
        this.send('uci');
        done.then(async () => {
          this.send('setoption name Hash value 32');
          await this.isReady();
          resolve();
        });
        setTimeout(() => {
          if (!this.worker) return;
          // If it never answered, mark failed; callers fall back to the JS search.
          resolve();
        }, 15000);
      } catch {
        this.failed = true;
        resolve();
      }
    });
    return this.ready;
  }

  /** Tear down a crashed worker; the next request boots a fresh one. */
  private restart() {
    try {
      this.worker?.terminate();
    } catch {
      /* ignore */
    }
    this.worker = null;
    this.ready = null;
    // wake anyone waiting on output from the dead worker
    for (const l of [...this.listeners]) l('bestmove (none)');
    this.listeners = [];
  }

  private send(cmd: string) {
    this.worker?.postMessage(cmd);
  }

  private waitFor(pred: (l: string) => boolean): Promise<string[]> {
    return new Promise((resolve) => {
      const lines: string[] = [];
      const fn = (l: string) => {
        lines.push(l);
        if (pred(l)) {
          this.listeners = this.listeners.filter((x) => x !== fn);
          resolve(lines);
        }
      };
      this.listeners.push(fn);
    });
  }

  private isReady() {
    const p = this.waitFor((l) => l === 'readyok');
    this.send('isready');
    return p;
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push({
        run: async () => {
          try {
            resolve(await fn());
          } catch (e) {
            reject(e);
          }
        },
      });
      this.pump();
    });
  }

  private async pump() {
    if (this.busy) return;
    const job = this.queue.shift();
    if (!job) return;
    this.busy = true;
    await job.run();
    this.busy = false;
    this.pump();
  }

  /**
   * Analyse a position. Scores are from the side to move's perspective.
   * Every search is time-capped (Stockfish stops at the depth or the cap, whichever
   * comes first), and a stuck search is stopped and its best line so far kept:
   * a slow machine gets a slightly shallower answer, never no answer.
   */
  analyse(fen: string, opts: { depth?: number; movetime?: number; multipv?: number; nodes?: number; maxMs?: number }): Promise<EngineLine[]> {
    return this.enqueue(async () => {
      await this.init();
      if (this.failed || !this.worker) return [];
      const multipv = opts.multipv ?? 1;
      const cap = Math.max(200, opts.maxMs ?? 4000);
      this.send(`setoption name MultiPV value ${multipv}`);
      this.send(`position fen ${fen}`);
      const seen: string[] = [];
      const collect = (l: string) => {
        seen.push(l);
      };
      this.listeners.push(collect);
      const p = this.waitFor((l) => l.startsWith('bestmove'));
      if (opts.nodes) this.send(`go nodes ${opts.nodes}`);
      else if (opts.movetime) this.send(`go movetime ${opts.movetime}`);
      else this.send(`go depth ${opts.depth ?? 10} movetime ${cap}`);
      // watchdog: ask it to stop, keep what it found; only a truly dead worker is restarted
      let t1 = 0;
      let t2 = 0;
      const timeout = new Promise<string[]>((res) => {
        t1 = window.setTimeout(() => {
          this.send('stop');
          t2 = window.setTimeout(() => {
            const got = [...seen];
            this.restart();
            res(got);
          }, 2500);
        }, (opts.movetime ?? cap) + 3000);
      });
      const lines = await Promise.race([p, timeout]);
      clearTimeout(t1);
      clearTimeout(t2);
      this.listeners = this.listeners.filter((x) => x !== collect);
      return parseInfo(lines.length ? lines : seen);
    });
  }

  newGame() {
    this.enqueue(async () => {
      await this.init();
      this.send('ucinewgame');
      await this.isReady();
    });
  }
}

export function parseInfo(lines: string[]): EngineLine[] {
  const best: Record<number, EngineLine> = {};
  for (const l of lines) {
    if (!l.startsWith('info') || !l.includes(' pv ')) continue;
    if (l.includes('lowerbound') || l.includes('upperbound')) continue;
    const depth = +(l.match(/ depth (\d+)/)?.[1] ?? 0);
    const mpv = +(l.match(/ multipv (\d+)/)?.[1] ?? 1);
    const mate = l.match(/score mate (-?\d+)/);
    const cp = l.match(/score cp (-?\d+)/);
    const pv = l.split(' pv ')[1].trim().split(/\s+/);
    if (!best[mpv] || depth >= best[mpv].depth) {
      best[mpv] = { move: pv[0], pv, cp: cp ? +cp[1] : null, mate: mate ? +mate[1] : null, depth };
    }
  }
  return Object.keys(best)
    .map(Number)
    .sort((a, b) => a - b)
    .map((k) => best[k]);
}

export const engine = new StockfishEngine();
