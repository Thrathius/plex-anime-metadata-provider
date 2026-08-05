import { getAnime, malIdFromResources } from './anidbClient';
import { searchTitles } from './anidbTitles';
import { getAnimeByMalId, searchAnimeByTitle } from './jikanClient';
import { MergedSource } from '../mappers/animeMapper';
import { AnidbAnime } from '../types/anidb';
import { logger } from '../utils/logger';

/**
 * Resolve a free-text title (+ optional external guid hint) to a fully
 * merged AniDB+MAL source record. Resolution order:
 *   1. If an `anidb://<aid>` guid hint was passed, use it directly.
 *   2. Otherwise search the AniDB title dump for the best candidate aid.
 *   3. Fetch the full AniDB record for that aid.
 *   4. Cross-reference to a MyAnimeList id via AniDB's own resource links;
 *      fall back to a Jikan title search only if AniDB has no MAL link.
 */
export async function resolveByTitle(title: string, guidHint?: string): Promise<MergedSource | undefined> {
  let aid: number | undefined;

  if (guidHint?.startsWith('anidb://')) {
    aid = parseInt(guidHint.replace('anidb://', ''), 10);
  }

  if (!aid) {
    const candidates = await searchTitles(title, 1);
    aid = candidates[0]?.aid;
  }

  if (!aid) return undefined;

  return resolveByAid(aid);
}

export async function resolveByAid(aid: number): Promise<MergedSource | undefined> {
  let anidb: AnidbAnime;
  try {
    anidb = await getAnime(aid);
  } catch (err) {
    logger.error({ err, aid }, 'Failed to fetch AniDB anime record');
    return undefined;
  }

  let mal;
  const malId = malIdFromResources(anidb);
  try {
    if (malId) {
      mal = await getAnimeByMalId(malId);
    } else {
      const results = await searchAnimeByTitle(anidb.mainTitle, 1);
      mal = results[0];
    }
  } catch (err) {
    logger.warn({ err, aid }, 'Failed to enrich with MyAnimeList/Jikan data, continuing with AniDB-only record');
  }

  return { anidb, mal };
}
