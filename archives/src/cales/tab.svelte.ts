/* Là où Repère parlait à un onglet YouTube, il parle ici à la page Archives : même forme, autre monde. */
import type { AvoidState, Methods } from '@/lib/rpc';
import type { PageContext } from '@/lib/types';
import { YoutubeError } from '@/lib/youtube/errors';
import { pilote } from '../page/pilote.svelte';
import { youtube } from '../page/pont';

export type TabStatus = 'looking' | 'ready' | 'none' | 'reload';

export class YoutubeTab {
  status = $state<TabStatus>('ready');
  page = $state.raw<PageContext>({ kind: 'other' });
  time = $state(0);
  avoidance = $state.raw<AvoidState>({ state: 'off', zones: [], whole: [] });

  constructor(
    private readonly onPage: (page: PageContext) => void,
    private readonly onSegment: (event: 'segment-end' | 'segment-cancel') => void,
    private readonly onTime: (t: number) => void = () => {},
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

  async call<M extends keyof Methods>(method: M, params: Methods[M][0], signal?: AbortSignal): Promise<Methods[M][1]> {
    if (method === 'transcript') return youtube('transcript', params as never, signal) as never;
    if (method === 'list') {
      const { target } = params as Methods['list'][0];
      // « ens:3#2 » : la deuxième playlist de la troisième recherche groupée.
      const [cle, rang] = ('listId' in target ? target.listId : target.continuation).split('#');
      const ensemble = pilote.ensembles.get(cle!);
      return (ensemble ? ensemble(Number(rang) || 0, signal) : youtube('list', params as never, signal)) as never;
    }
    throw new YoutubeError('missing', `Demande inconnue ici : ${method}`);
  }

  tell<M extends 'play' | 'segment' | 'allow' | 'stop' | 'marks'>(method: M, params: Methods[M][0]): void {
    // « allow » sert à l'évitement de sujets, que la colonne n'a pas.
    if (method !== 'allow') pilote.commander(method as never, params as never);
  }

  async navigate(url: string): Promise<void> {
    const u = new URL(url);
    pilote.ouvrir(u.searchParams.get('v')!, parseInt(u.searchParams.get('t') ?? '0', 10) || 0, u.searchParams.get('list') ?? undefined);
  }

  reload(): void {}
}
