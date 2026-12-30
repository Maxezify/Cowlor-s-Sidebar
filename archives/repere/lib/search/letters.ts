import { normalize } from '../text/normalize';

/** Rang alphabétique : on ignore l'article, comme dans un vrai index. */
export const sortKey = (text: string): string => normalize(text).replace(/^(?:(?:the|les?|la|an?)\s+|[ld]')(?=\S{2})/, '');

export const letterOf = (text: string): string => {
  const first = sortKey(text)[0]?.toUpperCase() ?? '';
  return /\p{L}/u.test(first) ? first : '#';
};
