import 'dotenv/config';

import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/database';
import { env } from './config/env';
import { logger } from './utils/logger';

const startServer = async (): Promise<void> => {
  await connectDatabase();

  const app = createApp();
  const server = app.listen(env.port, () => {
    logger.info({ port: env.port, env: env.nodeEnv }, 'LogLens backend listening');
  });

  const shutdown = (signal: string): void => {
    logger.warn({ signal }, 'Shutdown signal received, closing server');
    server.close(() => {
      void disconnectDatabase()
        .then(() => {
          logger.info('Graceful shutdown complete');
          process.exit(0);
        })
        .catch((err: unknown) => {
          logger.error({ err }, 'Error during database disconnect');
          process.exit(1);
        });
    });
  };

  process.on('SIGINT', () => {
    shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    shutdown('SIGTERM');
  });
};

void startServer().catch((err: unknown) => {
  logger.error({ err }, 'Failed to start LogLens backend');
  process.exit(1);
});
