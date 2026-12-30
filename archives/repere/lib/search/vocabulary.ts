import type { Doc } from './corpus';

const LETTER = /[\p{L}\p{N}]/u;
/** 0 : pas encore classé ; 1 : lettre ou chiffre ; 2 : autre. */
const kinds = new Uint8Array(0x10000);

/**
 * Parcourt les mots d'un texte normalisé. Équivaut à `matchAll(WORD)`, en bien
 * plus rapide : les grandes chaînes comptent des dizaines de millions de mots.
 */
export function eachWord(flat: string, visit: (word: string, start: number) => void): void {
  let start = -1;
  for (let i = 0; i <= flat.length; i++) {
    const code = i < flat.length ? flat.charCodeAt(i) : 32;
    const kind = kinds[code] || (kinds[code] = LETTER.test(String.fromCharCode(code)) ? 1 : 2);
    if (kind === 1) {
      if (start < 0) start = i;
    } else if (start >= 0) {
      visit(flat.slice(start, i), start);
      start = -1;
    }
  }
}

interface Entry {
  total: number;
  videos: number;
  last: number;
}

/** Tous les mots entendus dans les vidéos lues, avec leur nombre d'apparitions. */
export class Vocabulary {
  private readonly entries = new Map<string, Entry>();
  private readonly seen = new Set<Doc>();
  /** Nombre total de mots. */
  size = 0;

  /** Ajoute une vidéo, une seule fois ; renvoie les mots jamais rencontrés avant elle. */
  absorb(doc: Doc): string[] {
    if (this.seen.has(doc)) return [];
    this.seen.add(doc);
    const mark = this.seen.size;
    const fresh: string[] = [];
    eachWord(doc.flat, (word) => {
      this.size++;
      const entry = this.entries.get(word);
      if (!entry) {
        this.entries.set(word, { total: 1, videos: 1, last: mark });
        fresh.push(word);
        return;
      }
      entry.total++;
      if (entry.last !== mark) {
        entry.last = mark;
        entry.videos++;
      }
    });
    return fresh;
  }

  words(): Iterable<string> {
    return this.entries.keys();
  }
  count(word: string): number {
    return this.entries.get(word)?.total ?? 0;
  }
  videos(word: string): number {
    return this.entries.get(word)?.videos ?? 0;
  }
}
