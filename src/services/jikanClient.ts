import axios from 'axios';
import { env } from '../config/env';
import { cache } from './cache';
import { createRateLimitedQueue } from '../utils/rateLimiter';
import { logger } from '../utils/logger';

// Jikan (https://jikan.moe) is an open-source, read-only, unofficial wrapper
// around MyAnimeList's public data. It is NOT an authenticated bulk-export
// API — Jikan's own docs caution against using it to mass-populate a
// database. This client only ever fetches individual titles on-demand
// (never a bulk crawl), rate-limits itself well under Jikan's published
// 3 req/s / 60 req/min ceiling, and caches aggressively (see JIKAN_CACHE_TTL_HOURS)
// so a given title is fetched at most once per TTL window across all Plex
// requests. If you need guaranteed ToS compliance / higher volume, swap this
// client for the official OAuth2 MyAnimeList API v2 using your own client id.
const queue = createRateLimitedQueue(env.jikan.minIntervalMs);

export interface JikanAnime {
  malId: number;
  title: string;
  titleEnglish?: string;
  titleJapanese?: string;
  synopsis?: string;
  score?: number;
  genres: string[];
  studios: string[];
  poster?: string;
  banner?: string;
  episodes?: number;
  year?: number;
  rating?: string; // content rating, e.g. "PG-13"
  type?: string;
}

async function request<T>(pathAndQuery: string): Promise<T> {
  return queue.add(async () => {
    logger.debug({ pathAndQuery }, 'Fetching Jikan resource');
    const res = await axios.get(`${env.jikan.baseUrl}${pathAndQuery}`, { timeout: 15000 });
    return res.data as T;
  }) as Promise<T>;
}

export async function getAnimeByMalId(malId: number): Promise<JikanAnime | undefined> {
  return cache.wrap(`jikan:anime:${malId}`, env.jikan.cacheTtlHours, async () => {
    try {
      const data = await request<{ data: any }>(`/anime/${malId}/full`);
      return mapAnime(data.data);
    } catch (err: any) {
      if (err?.response?.status === 404) return undefined;
      throw err;
    }
  });
}

export async function searchAnimeByTitle(title: string, limit = 5): Promise<JikanAnime[]> {
  return cache.wrap(`jikan:search:${title.toLowerCase()}:${limit}`, env.jikan.cacheTtlHours, async () => {
    const data = await request<{ data: any[] }>(`/anime?q=${encodeURIComponent(title)}&limit=${limit}`);
    return data.data.map(mapAnime);
  });
}

function mapAnime(a: any): JikanAnime {
  return {
    malId: a.mal_id,
    title: a.title,
    titleEnglish: a.title_english ?? undefined,
    titleJapanese: a.title_japanese ?? undefined,
    synopsis: a.synopsis ?? undefined,
    score: a.score ?? undefined,
    genres: (a.genres ?? []).map((g: any) => g.name),
    studios: (a.studios ?? []).map((s: any) => s.name),
    poster: a.images?.jpg?.large_image_url ?? a.images?.jpg?.image_url ?? undefined,
    banner: a.trailer?.images?.maximum_image_url ?? undefined,
    episodes: a.episodes ?? undefined,
    year: a.year ?? undefined,
    rating: a.rating ?? undefined,
    type: a.type ?? undefined,
  };
}
