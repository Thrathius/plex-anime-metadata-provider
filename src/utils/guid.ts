import { env } from '../config/env';
import { METADATA_TYPE_NAME, MetadataType } from '../constants';

// RatingKey scheme (this provider's own IDs, opaque to Plex):
//   show:    anidb-{aid}
//   season:  anidb-{aid}-s{seasonIndex}      (0 = specials, 1 = main run)
//   episode: anidb-{aid}-s{seasonIndex}-e{episodeNumber}
//   movie:   anidb-{aid}-movie
export function showRatingKey(aid: number): string {
  return `anidb-${aid}`;
}
export function seasonRatingKey(aid: number, seasonIndex: number): string {
  return `anidb-${aid}-s${seasonIndex}`;
}
export function episodeRatingKey(aid: number, seasonIndex: number, epNumber: number | string): string {
  return `anidb-${aid}-s${seasonIndex}-e${epNumber}`;
}
export function movieRatingKey(aid: number): string {
  return `anidb-${aid}-movie`;
}

export function guidFor(type: MetadataType, ratingKey: string): string {
  return `${env.providerIdentifier}://${METADATA_TYPE_NAME[type]}/${ratingKey}`;
}

export function keyFor(ratingKey: string): string {
  return `/library/metadata/${ratingKey}`;
}

/** Parse this provider's own ratingKey format back into its parts. */
export interface ParsedRatingKey {
  aid: number;
  seasonIndex?: number;
  episodeNumber?: string;
  isMovie?: boolean;
}

export function parseRatingKey(ratingKey: string): ParsedRatingKey | undefined {
  let m = ratingKey.match(/^anidb-(\d+)-movie$/);
  if (m) return { aid: parseInt(m[1], 10), isMovie: true };

  m = ratingKey.match(/^anidb-(\d+)-s(\d+)-e(.+)$/);
  if (m) return { aid: parseInt(m[1], 10), seasonIndex: parseInt(m[2], 10), episodeNumber: m[3] };

  m = ratingKey.match(/^anidb-(\d+)-s(\d+)$/);
  if (m) return { aid: parseInt(m[1], 10), seasonIndex: parseInt(m[2], 10) };

  m = ratingKey.match(/^anidb-(\d+)$/);
  if (m) return { aid: parseInt(m[1], 10) };

  return undefined;
}
