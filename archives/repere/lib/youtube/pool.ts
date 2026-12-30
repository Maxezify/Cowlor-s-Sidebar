import { kindOf, type FailureKind } from './errors';

/** `blocked` : trop d'échecs d'affilée, quelle qu'en soit la cause. */
export type PoolEnd = 'done' | 'aborted' | 'blocked';

export interface PoolOptions<T, R> {
  run: (item: T, signal: AbortSignal) => Promise<R>;
  onDone: (item: T, result: R) => void;
  onFailed: (item: T, error: unknown) => void;
  /** Plus rien en cours : tout est lu, ou la lecture s'est arrêtée à cause de `reason`. */
  onIdle: (end: PoolEnd, reason?: FailureKind) => void;
  signal: AbortSignal;
  concurrency?: number;
  tries?: number;
  /** Attente avant un nouvel essai ; remplaçable dans les tests. */
  wait?: (ms: number, signal: AbortSignal) => Promise<void>;
}

export const sleep = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const stop = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop);
      resolve();
    }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });

/** Échecs d'affilée au-delà desquels insister ne ferait qu'aggraver un blocage. */
const GIVE_UP = 8;

/**
 * Lit plusieurs vidéos à la fois, en levant le pied dès que YouTube refuse.
 *
 * Un refus isolé est courant (environ 1 %) et ne change rien au rythme. Deux
 * refus rapprochés le divisent par deux ; il remonte après 20 succès.
 */
export class Pool<T, R> {
  private readonly queue: { item: T; attempt: number }[] = [];
  private readonly halt = new AbortController();
  private readonly signal: AbortSignal;
  private readonly most: number;
  private allowed: number;
  private active = 0;
  private streak = 0;
  private failures = 0;
  private sinceFailure = Infinity;
  private idle = true;
  private reason?: FailureKind;

  constructor(private readonly o: PoolOptions<T, R>) {
    this.most = o.concurrency ?? 8;
    this.allowed = this.most;
    this.signal = AbortSignal.any([o.signal, this.halt.signal]);
    this.signal.addEventListener('abort', () => this.settle(), { once: true });
  }

  add(items: Iterable<T>): void {
    for (const item of items) this.queue.push({ item, attempt: 0 });
    this.idle = false;
    this.pump();
    this.settle();
  }

  private settle(): void {
    if (this.idle || this.active) return;
    const stopped = this.signal.aborted;
    if (!stopped && this.queue.length) return;
    this.idle = true;
    if (this.halt.signal.aborted) this.o.onIdle('blocked', this.reason);
    else this.o.onIdle(stopped ? 'aborted' : 'done');
  }

  private pump(): void {
    while (!this.signal.aborted && this.active < this.allowed && this.queue.length) {
      this.active++;
      void this.work(this.queue.shift()!).finally(() => {
        this.active--;
        this.pump();
        this.settle();
      });
    }
  }

  private async work({ item, attempt }: { item: T; attempt: number }): Promise<void> {
    const { signal, o } = this;
    let result: R;
    try {
      result = await o.run(item, signal);
    } catch (error) {
      if (!signal.aborted) await this.failed(item, attempt, error);
      return;
    }
    if (signal.aborted) return;
    this.failures = 0;
    this.sinceFailure++;
    if (++this.streak >= 20 && this.allowed < this.most) {
      this.allowed++;
      this.streak = 0;
    }
    o.onDone(item, result);
  }

  private async failed(item: T, attempt: number, error: unknown): Promise<void> {
    const { signal, o } = this;
    const kind = kindOf(error);
    if (kind === 'format' || kind === 'missing') return o.onFailed(item, error);

    this.failures++;
    this.streak = 0;
    if (kind === 'blocked' || this.sinceFailure < 10) this.allowed = Math.max(1, this.allowed >> 1);
    this.sinceFailure = 0;
    if (this.failures >= GIVE_UP) {
      this.reason = kind;
      this.halt.abort();
      return;
    }
    if (attempt + 1 >= (o.tries ?? 4)) return o.onFailed(item, error);
    await (o.wait ?? sleep)((kind === 'blocked' ? 2_000 : 250) * 2 ** attempt, signal);
    if (!signal.aborted) this.queue.unshift({ item, attempt: attempt + 1 });
  }
}
