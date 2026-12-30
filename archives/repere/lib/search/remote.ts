import type { Progress, SearchSession } from './session';

/** Méthodes de l'index accessibles depuis le panneau, toutes asynchrones. */
export type Remote = {
  [K in keyof SearchSession as SearchSession[K] extends (...args: never[]) => unknown ? K : never]: SearchSession[K] extends (
    ...args: infer A
  ) => infer R
    ? (...args: A) => Promise<Awaited<R>>
    : never;
};

export type ToWorker = { id: number; method: keyof Remote; args: unknown[] };
export type FromWorker = { id: number; result?: unknown; error?: string } | { progress: Progress };

export function connect(worker: Worker, onProgress: (p: Progress) => void): Remote {
  let nextId = 1;
  const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
    if ('progress' in data) return onProgress(data.progress);
    const call = pending.get(data.id);
    pending.delete(data.id);
    if (data.error === undefined) call?.resolve(data.result);
    else call?.reject(new Error(data.error));
  };
  return new Proxy({} as Remote, {
    get: (_, method: keyof Remote) => (...args: unknown[]) =>
      new Promise((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        worker.postMessage({ id, method, args } satisfies ToWorker);
      }),
  });
}
