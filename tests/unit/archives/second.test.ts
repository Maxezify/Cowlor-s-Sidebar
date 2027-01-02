/* Le second lecteur, sur une vidéo factice : ce qu'il fait de ce que le premier raconte. */
import '../../support/navigateur-nu';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Nouvelle } from '../../../archives/src/contrat';

class Video extends EventTarget {
  currentTime = 50; playbackRate = 1; paused = false; ended = false; seeking = false; readyState = 4; muted = true;
  sauts = 0;
  play = vi.fn(async () => { this.paused = false; });
  pause = vi.fn(() => { this.paused = true; });
}
let v: Video, pub = false, bouton: { click: () => void } | null, page: EventTarget;
const ouvrir = async () => { vi.resetModules(); return import('../../../archives/src/cadre/second'); };
let m = await ouvrir();
beforeEach(async () => {
  vi.useFakeTimers({ now: 1_000_000 });
  v = new Video(); pub = false; bouton = null; page = new EventTarget();
  vi.stubGlobal('HTMLVideoElement', Video);
  vi.stubGlobal('document', Object.assign(page, { querySelector: (s: string) => (s === '#movie_player video' ? v : s.includes('ad-showing') ? (pub ? {} : null) : s.includes('mute') ? bouton : null) }));
  m = await ouvrir();
});
afterEach(() => { vi.useRealTimers(); });
/** L'événement tel que la page l'entend en capture : sa cible est la vidéo. */
const arrive = (type: string) => page.dispatchEvent(Object.defineProperty(new Event(type), 'target', { value: v }));
const reveiller = vi.fn();
const suivre = (time: number | undefined, marche = true, vitesse = 1) => m.suivre({ time, marche, vitesse }, reveiller);

describe('se régler sur la première', () => {
  it('au quart de seconde près, rien ne bouge', () => {
    suivre(50.2);
    expect([v.currentTime, v.playbackRate]).toEqual([50, 1]);
    suivre(49.8);
    expect([v.currentTime, v.playbackRate]).toEqual([50, 1]);
  });
  it('muette, elle se recale vite : trois secondes pour une seconde d’écart', () => {
    for (const [time, allure] of [[50.8, 1.25], [49.2, 0.75], [52, 1.25]] as const) { suivre(time); expect(v.playbackRate).toBeCloseTo(allure); }
    suivre(52, true, 2); expect(v.playbackRate).toBeCloseTo(2.5);
    expect(v.currentTime).toBe(50);
  });
  it('un peu de retard ou d’avance se rattrape en vitesse, sans coupure, et sans que cela s’entende', () => {
    v.muted = false;
    suivre(50.8); expect(v.playbackRate).toBeCloseTo(1.06);
    suivre(49.2); expect(v.playbackRate).toBeCloseTo(0.94);
    suivre(52); expect(v.playbackRate).toBeCloseTo(1.15);
    suivre(48, true, 2); expect(v.playbackRate).toBeCloseTo(1.7);
    expect(v.currentTime).toBe(50);
    suivre(50, true, 2); expect(v.playbackRate).toBe(2);
  });
  it('plus loin, on saute, un peu en avant : le temps de charger', () => {
    suivre(80);
    expect([v.currentTime, v.playbackRate]).toEqual([80.5, 1]);
  });
  it('un saut qui charge encore n’en appelle pas un autre avant six secondes, sauf si la première saute', () => {
    suivre(80); v.currentTime = 70;
    vi.advanceTimersByTime(500); suivre(80.5);
    expect(v.currentTime).toBe(70);
    vi.advanceTimersByTime(500); suivre(120);
    expect(v.currentTime).toBe(120.5);
    v.currentTime = 100;
    for (let i = 1; i <= 11; i++) { vi.advanceTimersByTime(500); suivre(120 + i / 2); }
    expect(v.currentTime).toBe(100);
    vi.advanceTimersByTime(1000); suivre(126.5);
    expect(v.currentTime).toBe(127);
  });
  it('pendant qu’elle cherche son image, on ne la fait pas chercher ailleurs', () => {
    v.seeking = true; suivre(80);
    expect(v.currentTime).toBe(50);
  });
  it('en pause, elle se pose à l’instant exact', () => {
    suivre(51, false);
    expect([v.currentTime, v.paused, v.playbackRate]).toEqual([51, true, 1]);
    suivre(51.2, false);
    expect(v.currentTime).toBe(51);
  });
  it('elle repart avec la première', () => {
    suivre(50, false); arrive('pause'); suivre(50, true);
    expect(v.paused).toBe(false);
  });
  it('sans instant, elle attend où elle est', () => {
    suivre(undefined, false);
    expect([v.currentTime, v.paused]).toEqual([50, true]);
  });
  it('une publicité chez elle : on n’y touche pas', () => {
    pub = true; suivre(80); suivre(undefined, false);
    expect([v.currentTime, v.paused]).toEqual([50, false]);
    expect(reveiller).not.toHaveBeenCalled();
  });
  it('encore sur sa vignette : son propre bouton, et seulement si la première marche', () => {
    v.readyState = 0; suivre(80, false);
    expect(reveiller).not.toHaveBeenCalled();
    suivre(80);
    expect(reveiller).toHaveBeenCalledTimes(1);
  });
});

describe('une pause à la main', () => {
  const dits: Nouvelle[] = [];
  let arreter = () => {};
  beforeEach(() => { dits.length = 0; arreter = m.surGeste((n) => dits.push(n)); });
  it('se dit ; celle que l’on a demandée, non', () => {
    suivre(50, true); v.pause(); arrive('pause');
    expect(dits).toEqual([{ event: 'geste', marche: false }]);
    suivre(50, false); arrive('pause');
    expect(dits).toHaveLength(1);
    void v.play(); arrive('play');
    expect(dits).toEqual([{ event: 'geste', marche: false }, { event: 'geste', marche: true }]);
  });
  it('un message de la première arrivé juste avant elle ne l’efface pas', () => {
    arrive('play'); suivre(50, true);
    v.pause(); suivre(50, true);
    expect(v.paused).toBe(true);
    arrive('pause');
    expect(dits).toEqual([{ event: 'geste', marche: false }]);
  });
  it('mais une vidéo arrêtée sans le dire, en se rechargeant, repart au message suivant', () => {
    arrive('play'); suivre(50, true);
    v.paused = true; suivre(50, true); suivre(50, true);
    expect([v.paused, dits]).toEqual([false, []]);
  });
  it('ni avant le premier réglage, ni pendant une publicité, ni à la fin de la vidéo', () => {
    arrive('pause'); arrive('play');
    expect(dits).toEqual([]);
    suivre(50, true); pub = true; arrive('pause'); pub = false; arrive('play');
    expect(dits).toEqual([]);
    suivre(50, true); v.ended = true; arrive('pause');
    expect(dits).toEqual([]);
    v.ended = false; arrive('pause');
    expect(dits).toHaveLength(1);
  });
  it('ni celle d’une autre vidéo de la page', () => {
    suivre(50, true);
    page.dispatchEvent(Object.defineProperty(new Event('pause'), 'target', { value: new Video() }));
    expect(dits).toEqual([]);
  });
  it('le canal fermé, plus rien ne s’écoute', () => {
    suivre(50, true); arreter(); arrive('pause');
    expect(dits).toEqual([]);
  });
});

describe('ce que la première raconte', () => {
  it('deux fois par seconde et à chaque geste ; rien de sûr pendant une publicité ; puis plus rien', () => {
    const dits: Nouvelle[] = [], fin = m.raconter((n) => dits.push(n));
    expect(dits).toEqual([{ event: 'etat', time: 50, marche: true, vitesse: 1 }]);
    v.paused = true; arrive('pause');
    expect(dits.at(-1)).toEqual({ event: 'etat', time: 50, marche: false, vitesse: 1 });
    v.paused = false; pub = true; vi.advanceTimersByTime(500);
    expect([dits.length, dits.at(-1)]).toEqual([3, { event: 'etat', marche: false }]);
    pub = false;
    for (const x of ['play', 'playing', 'seeking', 'seeked', 'ratechange', 'waiting', 'ended']) arrive(x);
    expect(dits).toHaveLength(10);
    fin(); arrive('play'); vi.advanceTimersByTime(2000);
    expect(dits).toHaveLength(10);
  });
  it('elle n’avance ni quand elle cherche, ni quand l’image manque, ni à la fin', () => {
    for (const x of [{ seeking: true }, { readyState: 2 }, { ended: true }, { paused: true }]) {
      v = Object.assign(new Video(), x);
      let dit: Nouvelle | undefined;
      m.raconter((n) => (dit = n))();
      expect(dit, JSON.stringify(x)).toMatchObject({ time: 50, marche: false });
    }
  });
});

describe('le son et la marche', () => {
  it('le bouton de YouTube d’abord, la vidéo elle-même s’il ne répond pas', async () => {
    const signal = new AbortController().signal, click = vi.fn(() => { v.muted = false; });
    bouton = { click };
    await m.son(false, signal); await m.son(false, signal);
    expect([v.muted, click.mock.calls.length]).toEqual([false, 1]);
    bouton = { click: () => {} };
    await m.son(true, signal);
    expect(v.muted).toBe(true);
    bouton = null;
    await m.son(false, signal);
    expect(v.muted).toBe(false);
  });
  it('une vidéo pas encore chargée attend, et l’on peut y renoncer', async () => {
    v.readyState = 0;
    const p = m.son(false, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(1000);
    expect(v.muted).toBe(true);
    v.readyState = 1;
    await vi.advanceTimersByTimeAsync(200); await p;
    expect(v.muted).toBe(false);
    v.readyState = 0;
    const arret = new AbortController(), q = m.son(true, arret.signal);
    arret.abort(); v.readyState = 1;
    await vi.advanceTimersByTimeAsync(200); await q;
    expect(v.muted).toBe(false);
  });
  it('la première s’arrête et repart sur demande, jamais pendant une publicité', () => {
    m.marcher(false); expect(v.paused).toBe(true);
    m.marcher(true); expect(v.paused).toBe(false);
    pub = true; m.marcher(false); expect(v.paused).toBe(false);
  });
});
