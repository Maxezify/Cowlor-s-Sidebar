/** Un sujet surveillé sur une chaîne. */
export interface Follow {
  channelId: string;
  channel: string;
  query: string;
  /** Vidéos déjà examinées : elles ne déclenchent plus d'alerte. */
  seen: string[];
}

export interface Alert {
  videoId: string;
  title: string;
  channel: string;
  query: string;
  time: number;
  text: string;
  count: number;
  foundAt: number;
}

export interface Settings {
  /** Langue des sous-titres ; vide pour suivre celle du navigateur. */
  captions: string;
  whole: boolean;
  fuzzy: boolean;
  translate: boolean;
  /** Secondes entre deux mots ; 0 pour toute la vidéo. */
  near: number;
  /** Secondes de lecture avant le mot trouvé. */
  lead: number;
  library: boolean;
  follows: Follow[];
  alerts: Alert[];
  /** Dernière vérification de la veille. */
  checkedAt: number;
  /** Dernières chaînes fouillées. */
  recent: { key: string; title: string }[];
  /** Sujets à éviter : pour chacun, son nom puis ses autres noms. */
  avoid: string[][];
  /** Coupe au plus juste, au risque d'entendre un bout du sujet. */
  avoidTight: boolean;
  /** Évite aussi les mots dits en passant. */
  avoidPassing: boolean;
}

export const DEFAULTS: Settings = {
  captions: '',
  whole: false,
  fuzzy: false,
  translate: false,
  near: 30,
  lead: 3,
  library: false,
  follows: [],
  alerts: [],
  checkedAt: 0,
  recent: [],
  avoid: [],
  avoidTight: false,
  avoidPassing: false,
};

export const loadSettings = async (): Promise<Settings> =>
  (await chrome.storage.local.get(DEFAULTS as unknown as Record<string, unknown>)) as unknown as Settings;

export const saveSettings = (patch: Partial<Settings>): Promise<void> => chrome.storage.local.set(patch);

export function onSettings(listener: (patch: Partial<Settings>) => void): () => void {
  const handler = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area !== 'local') return;
    listener(
      Object.fromEntries(Object.entries(changes).map(([k, c]) => [k, c.newValue ?? DEFAULTS[k as keyof Settings]])),
    );
  };
  chrome.storage.onChanged.addListener(handler);
  return () => chrome.storage.onChanged.removeListener(handler);
}
