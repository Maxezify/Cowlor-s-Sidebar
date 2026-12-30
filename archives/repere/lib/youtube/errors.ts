/**
 * - `retry`   refus passager, un nouvel essai suffit en général
 * - `blocked` YouTube demande de ralentir
 * - `missing` playlist, chaîne ou vidéo introuvable ou privée
 * - `format`  réponse illisible : YouTube a changé quelque chose
 * - `offline` pas de réseau, ou page fermée pendant l'appel
 */
export type FailureKind = 'retry' | 'blocked' | 'missing' | 'format' | 'offline';

export class YoutubeError extends Error {
  constructor(
    readonly kind: FailureKind,
    message: string,
  ) {
    super(message);
    this.name = 'YoutubeError';
  }
}

export const kindOf = (e: unknown): FailureKind => (e instanceof YoutubeError ? e.kind : 'offline');
