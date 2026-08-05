import express from 'express';
import pinoHttp from 'pino-http';
import { logger } from './utils/logger';
import { router } from './routes';

export function createApp() {
  const app = express();
  app.use(express.json());
  app.use(pinoHttp({ logger }));
  app.use('/', router);

  app.use((_req, res) => res.status(404).json({ error: 'not found' }));
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    logger.error({ err }, 'unhandled error');
    res.status(500).json({ error: 'internal error' });
  });

  return app;
}
