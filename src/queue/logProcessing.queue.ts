import { Queue } from 'bullmq';

import { env } from '../config/env';
import { createBullConnection } from '../config/redis';
import {
  LOG_PROCESSING_QUEUE_NAME,
  QUEUE_BACKOFF_DELAY_MS,
  QUEUE_REMOVE_ON_COMPLETE,
  QUEUE_REMOVE_ON_FAIL,
} from '../constants/queue';

export type LogProcessingJobData = {
  readonly logFileId: string;
  readonly ownerId: string;
  readonly storagePath: string;
  readonly originalFilename: string;
};

let logProcessingQueueInstance: Queue<LogProcessingJobData> | null = null;

export const getLogProcessingQueue = (): Queue<LogProcessingJobData> => {
  logProcessingQueueInstance ??= new Queue<LogProcessingJobData>(LOG_PROCESSING_QUEUE_NAME, {
    connection: createBullConnection(),
    defaultJobOptions: {
      attempts: env.worker.retries,
      backoff: { type: 'exponential', delay: QUEUE_BACKOFF_DELAY_MS },
      removeOnComplete: QUEUE_REMOVE_ON_COMPLETE,
      removeOnFail: QUEUE_REMOVE_ON_FAIL,
    },
  });
  return logProcessingQueueInstance;
};

export const closeLogProcessingQueue = async (): Promise<void> => {
  if (!logProcessingQueueInstance) {
    return;
  }
  const queue = logProcessingQueueInstance;
  logProcessingQueueInstance = null;
  await queue.close();
};
