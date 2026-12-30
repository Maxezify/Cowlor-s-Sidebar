import { spans } from '@/lib/spans';
import { button, shape } from './elements';

/** Pilotage du lecteur YouTube : saut, extraits, repères et bouton. */
export const video = (): HTMLVideoElement | null =>
  document.querySelector<HTMLVideoElement>(
    location.pathname.startsWith('/shorts/') ? '#shorts-player video' : '#movie_player video',
  );

/** Cadre du lecteur, visible aussi en plein écran. */
export const frame = (): HTMLElement | null =>
  document.querySelector(location.pathname.startsWith('/shorts/') ? '#shorts-player' : '#movie_player');

export const adShowing = (): boolean => document.querySelector('#movie_player.ad-showing') !== null;

/** Attend que la vidéo elle-même soit prête : pendant une publicité, sauter n'aurait aucun effet. */
async function ready(signal: AbortSignal): Promise<HTMLVideoElement | undefined> {
  const deadline = Date.now() + 90_000;
  while (!signal.aborted && Date.now() < deadline) {
    const v = video();
    if (v && v.readyState >= 1 && !adShowing()) return v;
    await new Promise((r) => setTimeout(r, 150));
  }
  return undefined;
}

let current = new AbortController();

/** Toute nouvelle action annule la précédente. */
export function stop(): void {
  current.abort();
  current = new AbortController();
}

export async function play(time: number): Promise<void> {
  stop();
  const { signal } = current;
  const v = await ready(signal);
  if (!v || signal.aborted) return;
  v.currentTime = time;
  await v.play().catch(() => {}); // Chrome peut exiger un premier clic dans la page.
}

/** Joue un extrait, puis prévient. Si l'utilisateur sort lui-même du passage, on lui rend la main. */
export async function segment(start: number, end: number, onEnd: () => void, onCancel: () => void): Promise<void> {
  stop();
  const { signal } = current;
  const finish = (callback: () => void) => {
    stop();
    callback();
  };
  const v = await ready(signal);
  if (signal.aborted) return;
  if (!v) return finish(onCancel);
  v.currentTime = start;
  // Écouté avant même que la lecture reprenne : le chargement peut durer plusieurs secondes.
  v.addEventListener(
    'seeking',
    () => {
      if (!adShowing() && (v.currentTime < start - 2 || v.currentTime > end)) finish(onCancel);
    },
    { signal },
  );
  v.addEventListener(
    'timeupdate',
    () => {
      if (adShowing() || v.seeking || v.currentTime < end) return;
      v.pause();
      finish(onEnd);
    },
    { signal },
  );
  v.addEventListener('ended', () => finish(onEnd), { signal });
  await v.play().catch(() => {}); // Chrome peut exiger un premier clic dans la page.
}

export function onTime(listener: (time: number) => void): () => void {
  let last = 0;
  const handler = (e: Event) => {
    const now = Date.now();
    if (e.target !== video() || adShowing() || now - last < 400) return;
    last = now;
    listener((e.target as HTMLVideoElement).currentTime);
  };
  // `timeupdate` ne remonte pas : on l'attrape à la descente.
  document.addEventListener('timeupdate', handler, true);
  return () => document.removeEventListener('timeupdate', handler, true);
}

/* Repères sur la barre de lecture */

interface Span {
  start: number;
  end: number;
}

/** Ce que la barre doit montrer : les passages trouvés, et les moments évités. */
let shown: { times: number[]; zones: Span[] } = { times: [], zones: [] };
let painted: { layer: HTMLElement; watcher: MutationObserver; resizer: ResizeObserver } | undefined;
/** Annule une pose de repères encore en attente, par exemple pendant une publicité. */
let painting = new AbortController();

export const showMarks = (times: number[]): Promise<void> => paint({ ...shown, times });
export const showZones = (zones: Span[]): Promise<void> => paint({ ...shown, zones });
export const clearMarks = (): void => void paint({ ...shown, times: [] });
export const clearBar = (): void => void paint({ times: [], zones: [] });

/**
 * Convertit un instant en abscisse. Avec des chapitres, YouTube découpe la barre
 * en morceaux séparés par de petits vides : il faut retrouver le bon morceau.
 */
function positions(bar: HTMLElement, times: number[], duration: number): number[] {
  const pieces = [...bar.querySelectorAll<HTMLElement>('.ytp-chapter-hover-container')].map((p) => ({
    left: p.offsetLeft,
    width: p.offsetWidth,
  }));
  const total = pieces.reduce((sum, p) => sum + p.width, 0);
  if (pieces.length < 2 || total < bar.offsetWidth / 2) return times.map((t) => (t / duration) * bar.offsetWidth);
  return times.map((t) => {
    let rest = (t / duration) * total;
    for (const piece of pieces) {
      if (rest <= piece.width) return piece.left + rest;
      rest -= piece.width;
    }
    return bar.offsetWidth;
  });
}

async function paint(next: typeof shown): Promise<void> {
  shown = next;
  painting.abort();
  painted?.watcher.disconnect();
  painted?.resizer.disconnect();
  painted?.layer.remove();
  painted = undefined;
  const { times, zones } = shown;
  if (!times.length && !zones.length) return;
  painting = new AbortController();
  const { signal } = painting;
  const v = await ready(signal);
  const bar = document.querySelector<HTMLElement>('#movie_player .ytp-progress-bar');
  if (!v || !bar || signal.aborted) return;

  const layer = document.createElement('div');
  layer.className = 'repere-marks';
  layer.setAttribute('aria-hidden', 'true');
  let redrawing = 0;
  const draw = () => {
    redrawing = 0;
    if (!Number.isFinite(v.duration) || v.duration <= 0) return;
    layer.replaceChildren(
      ...zones.map(({ start, end }) => {
        const [from, to] = positions(bar, [start, Math.min(end, v.duration)], v.duration);
        const zone = document.createElement('b');
        zone.style.left = `${Math.round(from!)}px`;
        zone.style.width = `${Math.max(3, Math.round(to! - from!))}px`;
        return zone;
      }),
      ...spans(positions(bar, times, v.duration), 7).map(([from, to]) => {
        const mark = document.createElement('i');
        mark.style.left = `${Math.round(from)}px`;
        mark.style.width = `${Math.round(to - from) + 4}px`;
        return mark;
      }),
    );
  };
  const redraw = () => (redrawing ||= requestAnimationFrame(draw));
  const watcher = new MutationObserver(redraw);
  const chapters = bar.querySelector('.ytp-chapters-container');
  if (chapters) watcher.observe(chapters, { childList: true, subtree: true, attributeFilter: ['style'] });
  const resizer = new ResizeObserver(redraw);
  resizer.observe(bar);
  bar.append(layer);
  painted = { layer, watcher, resizer };
  draw();
}

/* Bouton dans le lecteur */

/** Renvoie faux si le lecteur n'est pas encore construit. */
export function addButton(label: string, onClick: () => void): boolean {
  if (document.querySelector('.repere-button')) return true;
  const anchor = document.querySelector('#movie_player .ytp-right-controls .ytp-subtitles-button');
  if (!anchor) return false;
  const node = button('ytp-button repere-button', label, onClick);
  node.append(shape('svg', { viewBox: '0 0 24 24' }, shape('path', { d: 'M11 4.5a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm3.8 8.8 2.7 2.7M4.5 20h15' })));
  anchor.before(node);
  return true;
}
