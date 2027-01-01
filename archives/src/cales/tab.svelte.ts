/* Là où Repère parlait à un onglet YouTube, il parle ici à la page Archives. */
import type { PageContext, Transcript } from '@/lib/types';
import type { RawPage, Target } from '@/lib/youtube/collection';
import { pilote } from '../page/pilote.svelte';
import { youtube } from '../page/pont';

export class YoutubeTab {
  page = $state.raw<PageContext>({ kind: 'other' });
  time = $state(0);

  constructor(
    private readonly onPage: (page: PageContext) => void,
    private readonly onSegment: (event: 'segment-end' | 'segment-cancel') => void,
    private readonly onTime: (t: number) => void,
  ) {}

  start(): void {
    pilote.relier({
      page: (page) => {
        this.page = page;
        this.time = 0;
        this.onPage(page);
      },
      temps: (t) => {
        this.time = t;
        this.onTime(t);
      },
      extrait: (e) => this.onSegment(e),
    });
  }

  transcript(videoId: string, lang: string, signal: AbortSignal): Promise<Transcript> {
    return youtube('transcript', { videoId, lang }, signal);
  }
  async list(target: Target, lang: string, signal: AbortSignal): Promise<RawPage> {
    // « ens:3#2 » : la deuxième playlist de la troisième recherche groupée.
    const [cle, rang] = ('listId' in target ? target.listId : target.continuation).split('#');
    const ensemble = pilote.ensembles.get(cle!);
    return ensemble ? ensemble(Number(rang) || 0, signal) : youtube('list', { target, lang }, signal);
  }

  readonly tell: typeof pilote.commander = (method, params) => pilote.commander(method, params);
  navigate(videoId: string, time: number, listId?: string): void {
    pilote.ouvrir(videoId, Math.floor(time), listId);
  }
}
