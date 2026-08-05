import { createApp } from './app';
import { env } from './config/env';
import { logger } from './utils/logger';
import { ensureTitlesLoaded } from './services/anidbTitles';

async function main() {
  // Warm the AniDB title index at boot so the first Plex match request
  // doesn't pay the ~multi-MB dump download cost.
  try {
    await ensureTitlesLoaded();
  } catch (err) {
    logger.warn({ err }, 'Could not preload AniDB titles at startup; will retry lazily on first request');
  }

  const app = createApp();
  app.listen(env.port, () => {
    logger.info({ port: env.port, identifier: env.providerIdentifier }, 'Plex anime metadata provider listening');
  });
}

main().catch((err) => {
  logger.error({ err }, 'Fatal startup error');
  process.exit(1);
});
