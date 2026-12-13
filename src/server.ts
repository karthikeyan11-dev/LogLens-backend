import 'dotenv/config';

import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/database';
import { env } from './config/env';
import { connectRedis, disconnectRedis } from './config/redis';
import { closeEmailQueue } from './queue/email.queue';
import { closeLogProcessingQueue } from './queue/logProcessing.queue';
import { logger } from './utils/logger';

const startServer = async (): Promise<void> => {
  await connectDatabase();
  await connectRedis();

  const app = createApp();
  const server = app.listen(env.port, () => {
    logger.info({ port: env.port, env: env.nodeEnv }, 'LogLens backend listening');
  });

  const shutdown = (signal: string): void => {
    logger.warn({ signal }, 'Shutdown signal received, closing server');
    server.close(() => {
      void Promise.all([
        closeEmailQueue(),
        closeLogProcessingQueue(),
        disconnectDatabase(),
        disconnectRedis(),
      ])
        .then(() => {
          logger.info('Graceful shutdown complete');
          process.exit(0);
        })
        .catch((err: unknown) => {
          logger.error({ err }, 'Error during graceful shutdown');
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
