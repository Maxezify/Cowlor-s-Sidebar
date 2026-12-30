import { LANGUAGE_NAMES } from './text/languages';

/**
 * IA intégrée à Chrome : elle tourne sur l'ordinateur, sans rien envoyer.
 * Toutes ces fonctions sont facultatives, et l'extension marche sans elles.
 */
export type Readiness = 'ready' | 'download' | 'none';

export interface AiOptions {
  onDownload?: (share: number) => void;
  signal?: AbortSignal;
}

const readiness = async (ask: (() => Promise<Availability>) | undefined): Promise<Readiness> => {
  try {
    const answer = await ask?.();
    if (answer === 'available') return 'ready';
    return answer === 'downloadable' || answer === 'downloading' ? 'download' : 'none';
  } catch {
    return 'none';
  }
};

const monitor = (onDownload?: (share: number) => void) => (m: CreateMonitor) =>
  m.addEventListener('downloadprogress', (e) => onDownload?.(e.loaded));

/* Traduction */

export const translatorReadiness = (from: string, to: string): Promise<Readiness> =>
  readiness('Translator' in self ? () => Translator.availability({ sourceLanguage: from, targetLanguage: to }) : undefined);

export async function translateAll(texts: string[], from: string, to: string, o: AiOptions = {}): Promise<string[]> {
  const translator = await Translator.create({
    sourceLanguage: from,
    targetLanguage: to,
    monitor: monitor(o.onDownload),
    signal: o.signal,
  });
  try {
    const out: string[] = [];
    for (const text of texts) out.push((await translator.translate(text, { signal: o.signal })).trim());
    return out;
  } finally {
    translator.destroy();
  }
}

/* Résumé et recherche par sens */

/** Langues acceptées par les modèles de texte de Chrome. */
const FLUENT = ['en', 'es', 'ja', 'de', 'fr'];
const speak = (lang?: string): string => (lang && FLUENT.includes(lang) ? lang : 'en');

const summaryOptions = (heard: string | undefined, wanted: string) => ({
  type: 'tldr' as const,
  format: 'plain-text' as const,
  length: 'short' as const,
  expectedInputLanguages: [speak(heard)],
  outputLanguage: speak(wanted),
});

export const summaryReadiness = (heard: string | undefined, wanted: string): Promise<Readiness> =>
  heard && !FLUENT.includes(heard)
    ? Promise.resolve('none')
    : readiness('Summarizer' in self ? () => Summarizer.availability(summaryOptions(heard, wanted)) : undefined);

export async function summarize(text: string, title: string, heard: string | undefined, wanted: string, o: AiOptions = {}): Promise<string> {
  const summarizer = await Summarizer.create({
    ...summaryOptions(heard, wanted),
    sharedContext: 'Automatic subtitles of an online video. They may contain transcription mistakes.',
    monitor: monitor(o.onDownload),
    signal: o.signal,
  });
  try {
    return (await summarizer.summarize(text, { context: `Video title: ${title}`, signal: o.signal })).trim();
  } finally {
    summarizer.destroy();
  }
}

const meaningOptions = (asked: string, heard: string) => ({
  expectedInputs: [{ type: 'text' as const, languages: [...new Set(['en', speak(asked)])] }],
  expectedOutputs: [{ type: 'text' as const, languages: [speak(heard)] }],
});

export const meaningReadiness = (asked: string, heard: string): Promise<Readiness> =>
  FLUENT.includes(heard)
    ? readiness('LanguageModel' in self ? () => LanguageModel.availability(meaningOptions(asked, heard)) : undefined)
    : Promise.resolve('none');

const EXPRESSIONS = {
  type: 'object',
  properties: { expressions: { type: 'array', items: { type: 'string' }, maxItems: 14 } },
  required: ['expressions'],
  additionalProperties: false,
};

/** Expressions que l'on entend quand quelqu'un parle de `topic`. */
export async function expressionsFor(topic: string, asked: string, heard: string, o: AiOptions = {}): Promise<string[]> {
  const model = await LanguageModel.create({
    ...meaningOptions(asked, heard),
    initialPrompts: [
      {
        role: 'system',
        content:
          'You prepare searches in video subtitles. Given a topic, list the words and short expressions ' +
          '(one to three words each) that people actually say aloud when they talk about this topic: synonyms, ' +
          'everyday phrasings and closely related verbs or nouns. Avoid generic words that would match any video.',
      },
    ],
    monitor: monitor(o.onDownload),
    signal: o.signal,
  });
  try {
    const answer = await model.prompt(
      `Topic: ${JSON.stringify(topic)}\nWrite the expressions in ${LANGUAGE_NAMES[speak(heard)] ?? 'English'}.`,
      { responseConstraint: EXPRESSIONS, signal: o.signal },
    );
    return cleanExpressions(JSON.parse(answer)?.expressions, topic);
  } finally {
    model.destroy();
  }
}

/** Le modèle peut répéter, bavarder ou rendre autre chose qu'une liste. */
export function cleanExpressions(raw: unknown, topic: string): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set([topic.trim().toLowerCase()]);
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const text = item.replace(/["«»“”|]/g, '').replace(/\s+/g, ' ').trim();
    const key = text.toLowerCase();
    if (text.length < 3 || text.split(' ').length > 4 || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out.slice(0, 14);
}
