import axios from 'axios';
import zlib from 'zlib';
import { parseStringPromise } from 'xml2js';
import fs from 'fs';
import path from 'path';
import { env } from '../config/env';
import { logger } from '../utils/logger';

// AniDB provides a public "anime-titles" dump specifically so third-party
// tools can resolve a title to an AniDB anime id (aid) WITHOUT scraping the
// website or hammering the HTTP API's per-anime endpoint for search. This is
// the only sanctioned way to do title -> aid lookups; AniDB's policy
// (anidb.net/policy) explicitly prohibits scraping the site itself.
// https://wiki.anidb.net/API#Anime_Titles

export interface AnidbTitleEntry {
  aid: number;
  titles: { type: string; lang: string; title: string }[];
}

let index: Map<number, AnidbTitleEntry> = new Map();
let searchIndex: { normalized: string; aid: number }[] = [];
let lastRefresh = 0;

const DUMP_CACHE_PATH = path.join(path.dirname(env.cacheDbPath), 'anime-titles.xml');

function normalize(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function downloadDump(): Promise<string> {
  logger.info('Downloading AniDB anime-titles dump');
  const res = await axios.get(env.anidb.titlesDumpUrl, {
    responseType: 'arraybuffer',
    headers: {
      // AniDB asks that clients identify themselves even for the static dump.
      'User-Agent': `${env.anidb.clientName}/${env.anidb.clientVersion} (Plex anime metadata provider)`,
    },
  });
  const xml = zlib.gunzipSync(res.data as Buffer).toString('utf-8');
  fs.mkdirSync(path.dirname(DUMP_CACHE_PATH), { recursive: true });
  fs.writeFileSync(DUMP_CACHE_PATH, xml);
  return xml;
}

async function loadXml(): Promise<string> {
  const stale =
    !fs.existsSync(DUMP_CACHE_PATH) ||
    Date.now() - fs.statSync(DUMP_CACHE_PATH).mtimeMs > env.anidb.titlesRefreshHours * 3600 * 1000;
  if (stale) {
    try {
      return await downloadDump();
    } catch (err) {
      logger.error({ err }, 'Failed to download AniDB titles dump, falling back to disk cache if present');
      if (fs.existsSync(DUMP_CACHE_PATH)) return fs.readFileSync(DUMP_CACHE_PATH, 'utf-8');
      throw err;
    }
  }
  return fs.readFileSync(DUMP_CACHE_PATH, 'utf-8');
}

export async function ensureTitlesLoaded(): Promise<void> {
  if (index.size > 0 && Date.now() - lastRefresh < env.anidb.titlesRefreshHours * 3600 * 1000) return;

  const xml = await loadXml();
  const parsed = await parseStringPromise(xml);
  const animeArr = parsed.animetitles?.anime ?? [];

  const newIndex = new Map<number, AnidbTitleEntry>();
  const newSearch: { normalized: string; aid: number }[] = [];

  for (const a of animeArr) {
    const aid = parseInt(a.$.aid, 10);
    const titles = (a.title ?? []).map((t: any) => ({
      type: t.$.type as string,
      lang: (t.$['xml:lang'] as string) ?? '',
      title: typeof t === 'string' ? t : t._,
    }));
    newIndex.set(aid, { aid, titles });
    for (const t of titles) {
      newSearch.push({ normalized: normalize(t.title), aid });
    }
  }

  index = newIndex;
  searchIndex = newSearch;
  lastRefresh = Date.now();
  logger.info({ count: index.size }, 'AniDB titles index loaded');
}

export interface TitleSearchResult {
  aid: number;
  matchedTitle: string;
  score: number;
}

/**
 * Resolve a free-text title (as passed by Plex in a `match` request) to
 * candidate AniDB anime ids, best score first. Uses simple normalized
 * exact/substring matching — good enough given AniDB titles are already
 * fairly canonical; this can be swapped for a fuzzy-matching library later.
 */
export async function searchTitles(query: string, limit = 5): Promise<TitleSearchResult[]> {
  await ensureTitlesLoaded();
  const q = normalize(query);
  if (!q) return [];

  const scored = new Map<number, number>();
  const bestTitle = new Map<number, string>();

  for (const entry of searchIndex) {
    let score = 0;
    if (entry.normalized === q) score = 100;
    else if (entry.normalized.startsWith(q) || q.startsWith(entry.normalized)) score = 80;
    else if (entry.normalized.includes(q)) score = 60;
    else continue;

    const prev = scored.get(entry.aid) ?? 0;
    if (score > prev) {
      scored.set(entry.aid, score);
      bestTitle.set(entry.aid, entry.normalized);
    }
  }

  return [...scored.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([aid, score]) => ({ aid, score, matchedTitle: bestTitle.get(aid) ?? '' }));
}

export function getTitleEntry(aid: number): AnidbTitleEntry | undefined {
  return index.get(aid);
}
