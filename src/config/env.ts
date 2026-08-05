import dotenv from 'dotenv';
dotenv.config();

function required(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined) {
    throw new Error(`Missing required env var ${name}`);
  }
  return v;
}

function int(name: string, fallback: number): number {
  const v = process.env[name];
  return v ? parseInt(v, 10) : fallback;
}

export const env = {
  port: int('PORT', 8385),
  logLevel: process.env.LOG_LEVEL ?? 'info',

  providerIdentifier: required('PROVIDER_IDENTIFIER', 'tv.plex.agents.custom.magica.anianime'),
  providerTitle: required('PROVIDER_TITLE', 'Anime Metadata (AniDB + MyAnimeList)'),

  anidb: {
    clientName: required('ANIDB_CLIENT_NAME', 'magicaanianime'),
    clientVersion: required('ANIDB_CLIENT_VERSION', '1'),
    minIntervalMs: int('ANIDB_MIN_INTERVAL_MS', 2000),
    titlesRefreshHours: int('ANIDB_TITLES_REFRESH_HOURS', 24),
    cacheTtlHours: int('ANIDB_CACHE_TTL_HOURS', 72),
    httpApiUrl: 'http://api.anidb.net:9001/httpapi',
    titlesDumpUrl: 'https://anidb.net/api/anime-titles.xml.gz',
  },

  jikan: {
    baseUrl: required('JIKAN_BASE_URL', 'https://api.jikan.moe/v4'),
    minIntervalMs: int('JIKAN_MIN_INTERVAL_MS', 500),
    cacheTtlHours: int('JIKAN_CACHE_TTL_HOURS', 24),
  },

  cacheDbPath: required('CACHE_DB_PATH', './data/cache.sqlite'),
};
