import { compile, searchDoc } from './search/engine';
import { toDoc } from './search/corpus';
import { isEmpty, parseQuery } from './search/query';
import { quote } from './share';
import type { Alert, Follow } from './settings';
import type { Transcript } from './types';
import type { FeedEntry } from './youtube/collection';

/** Les sous-titres automatiques arrivent parfois des heures après la vidéo. */
const PATIENCE = 2 * 86_400_000;
const MOST_PER_CHANNEL = 5;

export interface WatchSources {
  feed: (channelId: string) => Promise<FeedEntry[]>;
  transcript: (videoId: string) => Promise<Transcript>;
}

export interface WatchReport {
  alerts: Alert[];
  seen: { channelId: string; ids: string[] }[];
}

/** Lit les nouvelles vidéos des chaînes suivies et y cherche les sujets demandés. */
export async function checkFollows(follows: Follow[], sources: WatchSources, now = Date.now()): Promise<WatchReport> {
  const report: WatchReport = { alerts: [], seen: [] };
  for (const [channelId, topics] of Map.groupBy(follows, (f) => f.channelId)) {
    try {
      const entries = await sources.feed(channelId);
      const isNew = (id: string) => topics.some((t) => !t.seen.includes(id));
      const seen: string[] = [];
      for (const entry of entries.filter((e) => isNew(e.id)).slice(0, MOST_PER_CHANNEL)) {
        const transcript = await sources.transcript(entry.id);
        if (transcript.texts.length || now - entry.publishedAt > PATIENCE) seen.push(entry.id);
        if (!transcript.texts.length) continue;
        const doc = toDoc({ id: entry.id, title: entry.title }, transcript);
        for (const topic of topics) {
          const query = parseQuery(topic.query);
          if (topic.seen.includes(entry.id) || isEmpty(query)) continue;
          const hits = searchDoc(doc, compile(query, { whole: true, near: 30 }));
          if (!hits.length) continue;
          report.alerts.push({
            videoId: entry.id,
            title: entry.title,
            channel: topic.channel,
            query: topic.query,
            time: hits[0]!.time,
            text: quote(hits[0]!, 140),
            count: hits.reduce((n, h) => n + h.count, 0),
            foundAt: now,
          });
        }
      }
      if (seen.length) report.seen.push({ channelId, ids: seen });
    } catch {
      // Une chaîne injoignable ne doit pas empêcher les autres : on réessaiera la prochaine fois.
    }
  }
  return report;
}

const MOST_SEEN = 60;

export const markSeen = (follows: Follow[], seen: WatchReport['seen']): Follow[] =>
  follows.map((f) => {
    const ids = seen.find((s) => s.channelId === f.channelId)?.ids ?? [];
    return ids.length ? { ...f, seen: [...new Set([...ids, ...f.seen])].slice(0, MOST_SEEN) } : f;
  });
