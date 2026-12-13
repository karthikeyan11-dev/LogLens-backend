import { Queue } from 'bullmq';

import { env } from '../config/env';
import { createBullConnection } from '../config/redis';
import {
  EMAIL_QUEUE_NAME,
  QUEUE_BACKOFF_DELAY_MS,
  QUEUE_REMOVE_ON_COMPLETE,
  QUEUE_REMOVE_ON_FAIL,
} from '../constants/queue';

export type EmailJobData = {
  readonly to: string;
  readonly toName: string;
  readonly subject: string;
  readonly html: string;
};

let emailQueueInstance: Queue<EmailJobData> | null = null;

export const getEmailQueue = (): Queue<EmailJobData> => {
  emailQueueInstance ??= new Queue<EmailJobData>(EMAIL_QUEUE_NAME, {
    connection: createBullConnection(),
    defaultJobOptions: {
      attempts: env.worker.retries,
      backoff: { type: 'exponential', delay: QUEUE_BACKOFF_DELAY_MS },
      removeOnComplete: QUEUE_REMOVE_ON_COMPLETE,
      removeOnFail: QUEUE_REMOVE_ON_FAIL,
    },
  });
  return emailQueueInstance;
};

export const closeEmailQueue = async (): Promise<void> => {
  if (!emailQueueInstance) {
    return;
  }
  const queue = emailQueueInstance;
  emailQueueInstance = null;
  await queue.close();
};
