import 'dotenv/config';

import { connectDatabase, disconnectDatabase } from '../config/database';
import { env } from '../config/env';
import { connectRedis, disconnectRedis } from '../config/redis';
import { closeEmailQueue } from '../queue/email.queue';
import { closeLogProcessingQueue } from '../queue/logProcessing.queue';
import { logger } from '../utils/logger';
import { startEmailWorker } from './email.worker';
import { startLogProcessingWorker } from './logProcessing.worker';

const startWorkers = async (): Promise<void> => {
  await connectDatabase();
  await connectRedis();

  const emailWorker = startEmailWorker();
  const logProcessingWorker = startLogProcessingWorker();

  logger.info(
    { provider: env.email.provider, retries: env.worker.retries },
    'Email worker started',
  );
  logger.info(
    { storage: env.storage.provider, retries: env.worker.retries },
    'Log processing worker started',
  );

  const shutdown = async (signal: string): Promise<void> => {
    logger.warn({ signal }, 'Workers shutting down');
    try {
      await Promise.all([emailWorker.close(), logProcessingWorker.close()]);
      await Promise.all([closeEmailQueue(), closeLogProcessingQueue()]);
      await Promise.all([disconnectDatabase(), disconnectRedis()]);
      logger.info('Worker graceful shutdown complete');
      process.exit(0);
    } catch (err: unknown) {
      logger.error({ err }, 'Error during worker shutdown');
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
};

void startWorkers().catch((err: unknown) => {
  logger.error({ err }, 'Failed to start LogLens workers');
  process.exit(1);
});
