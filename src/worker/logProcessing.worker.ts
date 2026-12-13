import { Worker } from 'bullmq';

import { createBullConnection } from '../config/redis';
import { LOG_PROCESSING_QUEUE_NAME } from '../constants/queue';
import type { LogProcessingJobData } from '../queue/logProcessing.queue';
import { processQueuedLogFileService } from '../service/logFile.service';
import { logger } from '../utils/logger';

export const startLogProcessingWorker = (): Worker<LogProcessingJobData> => {
  const worker = new Worker<LogProcessingJobData>(
    LOG_PROCESSING_QUEUE_NAME,
    async (job) => {
      const maxAttempts = job.opts.attempts ?? 1;
      const isFinalAttempt = job.attemptsMade + 1 >= maxAttempts;
      await processQueuedLogFileService(job.data, isFinalAttempt);
    },
    { connection: createBullConnection() },
  );

  worker.on('failed', (job, err) => {
    logger.error(
      { jobId: job?.id, logFileId: job?.data.logFileId, err },
      'Log processing job failed',
    );
  });

  worker.on('completed', (job) => {
    logger.info(
      { jobId: job.id, logFileId: job.data.logFileId, filename: job.data.originalFilename },
      'Log processing job completed',
    );
  });

  return worker;
};
