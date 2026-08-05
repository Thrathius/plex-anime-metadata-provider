import { Router, Request, Response } from 'express';
import { buildMediaProviderDescriptor } from '../models/MediaProvider';
import { resolveByAid, resolveByTitle } from '../services/resolver';
import { isMovie, mapEpisode, mapSeason, mapShowOrMovie, splitSeasons } from '../mappers/animeMapper';
import { parseRatingKey } from '../utils/guid';
import { PlexMediaContainer, PlexMetadata } from '../models/Metadata';
import { env } from '../config/env';
import { MAIN_SEASON_INDEX, SPECIALS_SEASON_INDEX } from '../constants';
import { logger } from '../utils/logger';

export const router = Router();

function container(metadata: PlexMetadata[]): PlexMediaContainer {
  return {
    MediaContainer: {
      offset: 0,
      totalSize: metadata.length,
      size: metadata.length,
      identifier: env.providerIdentifier,
      Metadata: metadata,
    },
  };
}

// --- Provider descriptor -------------------------------------------------
router.get('/', (_req: Request, res: Response) => {
  res.json(buildMediaProviderDescriptor());
});

// --- Match feature --------------------------------------------------------
router.post('/library/metadata/matches', async (req: Request, res: Response) => {
  try {
    const body = req.body ?? {};
    const title: string | undefined = body.title ?? body.parentTitle ?? body.grandparentTitle;
    if (!title) return res.status(400).json({ error: 'title (or parentTitle/grandparentTitle) is required' });

    const source = await resolveByTitle(title, body.guid);
    if (!source) return res.json(container([]));

    const { anidb } = source;
    let metadata: PlexMetadata;

    if (isMovie(anidb)) {
      metadata = mapShowOrMovie(source);
    } else if (body.parentTitle && !body.title) {
      // Season match request
      const { main } = splitSeasons(anidb);
      metadata = mapSeason(anidb, MAIN_SEASON_INDEX, main);
    } else {
      metadata = mapShowOrMovie(source);
      if (body.includeChildren) {
        const { specials, main } = splitSeasons(anidb);
        const seasons: PlexMetadata[] = [];
        if (specials.length) seasons.push(mapSeason(anidb, SPECIALS_SEASON_INDEX, specials));
        if (main.length) seasons.push(mapSeason(anidb, MAIN_SEASON_INDEX, main));
        metadata.Children = { size: seasons.length, Metadata: seasons };
      }
    }

    res.json(container([metadata]));
  } catch (err) {
    logger.error({ err }, 'match request failed');
    res.status(500).json({ error: 'internal error' });
  }
});

// --- Metadata feature -------------------------------------------------------
router.get('/library/metadata/:ratingKey/images', async (req: Request, res: Response) => {
  const parsed = parseRatingKey(req.params.ratingKey);
  if (!parsed) return res.status(404).json({ error: 'not found' });

  const source = await resolveByAid(parsed.aid);
  if (!source) return res.status(404).json({ error: 'not found' });

  const metadata = mapShowOrMovie(source);
  res.json({
    MediaContainer: {
      offset: 0,
      totalSize: metadata.Image?.length ?? 0,
      size: metadata.Image?.length ?? 0,
      identifier: env.providerIdentifier,
      Image: metadata.Image ?? [],
    },
  });
});

router.get('/library/metadata/:ratingKey/children', async (req: Request, res: Response) => {
  const parsed = parseRatingKey(req.params.ratingKey);
  if (!parsed) return res.status(404).json({ error: 'not found' });

  const source = await resolveByAid(parsed.aid);
  if (!source) return res.status(404).json({ error: 'not found' });
  const { anidb, mal } = source;
  const { specials, main } = splitSeasons(anidb);

  let items: PlexMetadata[] = [];
  if (parsed.seasonIndex === undefined) {
    // Show -> Seasons
    if (specials.length) items.push(mapSeason(anidb, SPECIALS_SEASON_INDEX, specials));
    if (main.length) items.push(mapSeason(anidb, MAIN_SEASON_INDEX, main));
  } else {
    // Season -> Episodes
    const episodes = parsed.seasonIndex === SPECIALS_SEASON_INDEX ? specials : main;
    items = episodes.map((ep) => mapEpisode(anidb, parsed.seasonIndex!, ep, mal));
  }

  const start = parseInt((req.query['X-Plex-Container-Start'] as string) ?? req.headers['x-plex-container-start'] as string ?? '0', 10) || 0;
  const size = parseInt((req.query['X-Plex-Container-Size'] as string) ?? req.headers['x-plex-container-size'] as string ?? '20', 10) || 20;
  const page = items.slice(start, start + size);

  res.json({
    MediaContainer: {
      offset: start,
      totalSize: items.length,
      size: page.length,
      identifier: env.providerIdentifier,
      Metadata: page,
    },
  });
});

router.get('/library/metadata/:ratingKey', async (req: Request, res: Response) => {
  const parsed = parseRatingKey(req.params.ratingKey);
  if (!parsed) return res.status(404).json({ error: 'not found' });

  const source = await resolveByAid(parsed.aid);
  if (!source) return res.status(404).json({ error: 'not found' });
  const { anidb, mal } = source;

  let metadata: PlexMetadata;

  if (parsed.isMovie || parsed.seasonIndex === undefined) {
    metadata = mapShowOrMovie(source);
    if (req.query.includeChildren === '1') {
      const { specials, main } = splitSeasons(anidb);
      const seasons: PlexMetadata[] = [];
      if (specials.length) seasons.push(mapSeason(anidb, SPECIALS_SEASON_INDEX, specials));
      if (main.length) seasons.push(mapSeason(anidb, MAIN_SEASON_INDEX, main));
      metadata.Children = { size: seasons.length, Metadata: seasons };
    }
  } else if (parsed.episodeNumber === undefined) {
    const { specials, main } = splitSeasons(anidb);
    const episodes = parsed.seasonIndex === SPECIALS_SEASON_INDEX ? specials : main;
    metadata = mapSeason(anidb, parsed.seasonIndex, episodes);
    if (req.query.includeChildren === '1') {
      metadata.Children = {
        size: episodes.length,
        Metadata: episodes.map((ep) => mapEpisode(anidb, parsed.seasonIndex!, ep, mal)),
      };
    }
  } else {
    const { specials, main } = splitSeasons(anidb);
    const episodes = parsed.seasonIndex === SPECIALS_SEASON_INDEX ? specials : main;
    const ep = episodes.find((e) => e.epno.replace(/^S/i, '') === parsed.episodeNumber);
    if (!ep) return res.status(404).json({ error: 'episode not found' });
    metadata = mapEpisode(anidb, parsed.seasonIndex, ep, mal);
  }

  res.json(container([metadata]));
});
