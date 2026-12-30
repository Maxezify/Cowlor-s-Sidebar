import type { CollectionPage, PageContext, Transcript } from './types';
import { YoutubeError, type FailureKind } from './youtube/errors';
import type { FeedEntry, RawPage } from './youtube/collection';
import type { Avoidance } from './search/topic';

/** Où en est l'évitement dans la vidéo ouverte. `silent` : pas de sous-titres, donc rien à analyser. */
export interface AvoidState extends Avoidance {
  state: 'off' | 'reading' | 'ready' | 'silent' | 'failed';
}

/** Ce que le panneau peut demander à la page YouTube. */
export interface Methods {
  context: [params: undefined, result: PageContext];
  transcript: [params: { videoId: string; lang: string }, result: Transcript];
  list: [params: { target: { listId: string } | { continuation: string }; lang: string }, result: RawPage];
  channel: [params: { url: string; lang: string }, result: string];
  feed: [params: { channelId: string }, result: FeedEntry[]];
  /** `at` : l'instant voulu, que `time` précède de quelques secondes. */
  play: [params: { time: number; at: number }, result: void];
  segment: [params: { start: number; end: number; at: number }, result: void];
  /** Ne pas sauter le moment qui contient cet instant, même s'il parle d'un sujet évité. */
  allow: [params: { at: number }, result: void];
  avoidance: [params: undefined, result: AvoidState];
  stop: [params: undefined, result: void];
  marks: [params: { times: number[] }, result: void];
}
export type { CollectionPage };

export type PageEvent =
  | { event: 'context'; context: PageContext }
  | { event: 'time'; time: number }
  | { event: 'avoidance'; avoidance: AvoidState }
  /** Clic sur le logo alors que le panneau est ouvert. */
  | { event: 'close' }
  | { event: 'segment-end' }
  | { event: 'segment-cancel' };

export const PORT = 'repere';

type Request = { id: number; method: keyof Methods; params: unknown } | { id: number; cancel: true };
type Response = { id: number; result: unknown } | { id: number; error: string; kind: FailureKind };

export type Handlers = {
  [M in keyof Methods]: (params: Methods[M][0], signal: AbortSignal) => Methods[M][1] | Promise<Methods[M][1]>;
};

/** Côté page : répond aux demandes d'un panneau. */
export function serve(port: chrome.runtime.Port, handlers: Handlers): void {
  const running = new Map<number, AbortController>();
  const send = (message: Response) => {
    try {
      port.postMessage(message);
    } catch {
      // Le panneau s'est fermé pendant l'appel : plus personne à prévenir.
    }
  };
  port.onMessage.addListener(async (request: Request) => {
    if ('cancel' in request) {
      running.get(request.id)?.abort();
      return;
    }
    const controller = new AbortController();
    running.set(request.id, controller);
    try {
      const handler = handlers[request.method] as (p: unknown, s: AbortSignal) => unknown;
      const result = await handler(request.params, controller.signal);
      if (!controller.signal.aborted) send({ id: request.id, result });
    } catch (e) {
      const kind = e instanceof YoutubeError ? e.kind : 'format';
      if (!controller.signal.aborted) send({ id: request.id, error: e instanceof Error ? e.message : String(e), kind });
    } finally {
      running.delete(request.id);
    }
  });
  port.onDisconnect.addListener(() => {
    for (const controller of running.values()) controller.abort();
  });
}

/** Côté panneau : une page YouTube ouverte dans un onglet. */
export class PageLink {
  private port: chrome.runtime.Port;
  private nextId = 1;
  private readonly pending = new Map<number, { resolve: (v: never) => void; reject: (e: unknown) => void }>();
  closed = false;

  constructor(
    readonly tabId: number,
    onEvent: (event: PageEvent) => void,
    onClose: () => void,
  ) {
    this.port = chrome.tabs.connect(tabId, { name: PORT, frameId: 0 });
    this.port.onMessage.addListener((message: Response | PageEvent) => {
      if ('event' in message) return onEvent(message);
      const call = this.pending.get(message.id);
      this.pending.delete(message.id);
      if (!call) return;
      if ('error' in message) call.reject(new YoutubeError(message.kind, message.error));
      else call.resolve(message.result as never);
    });
    this.port.onDisconnect.addListener(() => {
      void chrome.runtime.lastError; // lu pour éviter un avertissement dans la console
      this.finish();
      onClose();
    });
  }

  private finish(): void {
    this.closed = true;
    const lost = new YoutubeError('offline', 'La page YouTube a été fermée ou rechargée');
    for (const call of this.pending.values()) call.reject(lost);
    this.pending.clear();
  }

  call<M extends keyof Methods>(method: M, params: Methods[M][0], signal?: AbortSignal): Promise<Methods[M][1]> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(signal.reason);
      if (this.closed) return reject(new YoutubeError('offline', 'Page YouTube absente'));
      const id = this.nextId++;
      const cancel = () => {
        this.pending.delete(id);
        if (!this.closed) this.port.postMessage({ id, cancel: true } satisfies Request);
        reject(signal!.reason);
      };
      const done = () => signal?.removeEventListener('abort', cancel);
      signal?.addEventListener('abort', cancel, { once: true });
      this.pending.set(id, {
        resolve: (v) => (done(), resolve(v)),
        reject: (e) => (done(), reject(e)),
      });
      this.port.postMessage({ id, method, params } satisfies Request);
    });
  }

  close(): void {
    this.finish();
    this.port.disconnect();
  }
}
