import axios from 'axios';
import { parseStringPromise } from 'xml2js';
import { env } from '../config/env';
import { cache } from './cache';
import { createRateLimitedQueue } from '../utils/rateLimiter';
import { logger } from '../utils/logger';
import { AnidbAnime, AnidbEpisode } from '../types/anidb';

// Official AniDB HTTP API client (http://api.anidb.net:9001/httpapi).
// Registration required: https://anidb.net/perl-bin/animedb.pl?show=client
// This deliberately does NOT touch anidb.net's website — AniDB's policy
// (anidb.net/policy) prohibits scraping the site; the HTTP API + the public
// anime-titles dump (see anidbTitles.ts) are the sanctioned integration
// points, and both are rate-limited/cached here to stay within AniDB's
// abuse thresholds (never below ANIDB_MIN_INTERVAL_MS between requests).
const queue = createRateLimitedQueue(env.anidb.minIntervalMs);

const AIDB_IMAGE_BASE = 'https://cdn.anidb.net/images/main/';

// AniDB's <tags> tree mixes genuine descriptive tags with structural/
// housekeeping category nodes (e.g. "content indicators", "target audience",
// "maintenance tags", "unsorted"). Those show up with weight=0 and no useful
// signal for a Genre list, so: require a minimum weight and drop known
// housekeeping tag names outright.
const MIN_TAG_WEIGHT = 200;
const TAG_BLOCKLIST = new Set([
  'maintenance tags',
  'content indicators',
  'target audience',
  'themes',
  'fetishes',
  'setting',
  'elements',
  'time',
  'place',
  'origin',
  'cast',
  'tropes',
  'technical aspects',
  'unsorted',
  'new',
  'ending tags that need merging',
  'to be moved to character',
  'multi-anime projects',
  'original work',
  'plot continuity',
]);
const MAX_GENRES = 10;

function textOf(node: any): string | undefined {
  if (node === undefined) return undefined;
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return textOf(node[0]);
  if (typeof node === 'object' && '_' in node) return node._;
  return undefined;
}

async function fetchRaw(aid: number): Promise<string> {
  return queue.add(async () => {
    logger.debug({ aid }, 'Fetching AniDB HTTP API anime record');
    const res = await axios.get(env.anidb.httpApiUrl, {
      params: {
        request: 'anime',
        client: env.anidb.clientName,
        clientver: env.anidb.clientVersion,
        protover: 1,
        aid,
      },
      headers: {
        'User-Agent': `${env.anidb.clientName}/${env.anidb.clientVersion} (Plex anime metadata provider)`,
      },
      timeout: 15000,
    });
    return res.data as string;
  }) as Promise<string>;
}

async function parseAnimeAsync(xml: string, aid: number): Promise<AnidbAnime> {
  const doc = await parseStringPromise(xml);

  if (doc.error) {
    const message = textOf(doc.error) ?? 'unknown AniDB error';
    throw new Error(`AniDB HTTP API error for aid=${aid}: ${message}`);
  }

  const anime = doc.anime;
  const titlesNode = anime.titles?.[0]?.title ?? [];
  const titles = titlesNode.map((t: any) => ({
    type: t.$?.type ?? 'unknown',
    lang: t.$?.['xml:lang'] ?? '',
    title: textOf(t) ?? '',
  }));

  const mainTitle =
    titles.find((t: any) => t.type === 'main')?.title ??
    titles.find((t: any) => t.lang === 'en')?.title ??
    titles[0]?.title ??
    `AniDB #${aid}`;

  const episodesNode = anime.episodes?.[0]?.episode ?? [];
  const episodes: AnidbEpisode[] = episodesNode.map((ep: any) => {
    const epTitles = (ep.title ?? []).map((t: any) => ({
      lang: t.$?.['xml:lang'] ?? '',
      title: textOf(t) ?? '',
    }));
    return {
      epid: parseInt(ep.$.id, 10),
      epno: textOf(ep.epno) ?? '',
      type: parseInt(ep.epno?.[0]?.$?.type ?? '1', 10),
      length: ep.length ? parseInt(textOf(ep.length) ?? '0', 10) : undefined,
      airdate: textOf(ep.airdate),
      titles: epTitles,
      summary: textOf(ep.summary),
    };
  });

  const genres = (anime.tags?.[0]?.tag ?? [])
    .map((t: any) => ({ name: textOf(t.name), weight: parseInt(t.$?.weight ?? '0', 10) }))
    .filter((t: { name?: string; weight: number }) => t.name && t.weight >= MIN_TAG_WEIGHT)
    .filter((t: { name?: string; weight: number }) => !TAG_BLOCKLIST.has((t.name as string).toLowerCase()))
    .sort((a: { weight: number }, b: { weight: number }) => b.weight - a.weight)
    .slice(0, MAX_GENRES)
    .map((t: { name?: string }) => t.name as string);

  const characters = (anime.characters?.[0]?.character ?? []).map((c: any) => ({
    name: textOf(c.name) ?? '',
    picture: c.picture ? `${AIDB_IMAGE_BASE}${textOf(c.picture)}` : undefined,
    seiyuu: textOf(c.seiyuu?.[0]),
    seiyuuPicture: c.seiyuu?.[0]?.$?.picture ? `${AIDB_IMAGE_BASE}${c.seiyuu[0].$.picture}` : undefined,
  }));

  // AniDB's <creators> list mixes the actual production studio in with
  // individual crew (director, composer, character designer, ...), each
  // tagged with its own `type`. Keep the raw type here; the mapper decides
  // how each type is surfaced (Studio vs Director/Writer/Producer).
  const creators = (anime.creators?.[0]?.name ?? []).map((c: any) => ({
    name: textOf(c) ?? '',
    type: c.$?.type ?? 'Other',
  }));

  const resources = (anime.resources?.[0]?.resource ?? []).map((r: any) => ({
    type: r.$?.type ?? '',
    id: textOf(r.externalentity?.[0]?.identifier?.[0]) ?? '',
  }));

  return {
    aid,
    type: textOf(anime.type),
    episodeCount: anime.episodecount ? parseInt(textOf(anime.episodecount) ?? '0', 10) : undefined,
    startDate: textOf(anime.startdate),
    endDate: textOf(anime.enddate),
    titles,
    mainTitle,
    description: textOf(anime.description),
    picture: anime.picture ? `${AIDB_IMAGE_BASE}${textOf(anime.picture)}` : undefined,
    ratings: {
      permanent: anime.ratings?.[0]?.permanent?.[0]?._
        ? parseFloat(anime.ratings[0].permanent[0]._)
        : undefined,
      temporary: anime.ratings?.[0]?.temporary?.[0]?._
        ? parseFloat(anime.ratings[0].temporary[0]._)
        : undefined,
    },
    genres,
    characters,
    creators,
    resources,
    episodes,
  };
}

export async function getAnime(aid: number): Promise<AnidbAnime> {
  return cache.wrap(`anidb:anime:${aid}`, env.anidb.cacheTtlHours, async () => {
    const xml = await fetchRaw(aid);
    return parseAnimeAsync(xml, aid);
  });
}

/** Resolve a MyAnimeList id from AniDB's cross-reference resource list, if present. */
export function malIdFromResources(anime: AnidbAnime): number | undefined {
  const res = anime.resources?.find((r) => r.type === '2' || r.type === 'mal' || r.type === 'MAL');
  return res ? parseInt(res.id, 10) || undefined : undefined;
}
