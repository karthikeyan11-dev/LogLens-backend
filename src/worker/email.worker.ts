import { Worker } from 'bullmq';

import { createBullConnection } from '../config/redis';
import { EMAIL_QUEUE_NAME } from '../constants/queue';
import type { EmailJobData } from '../queue/email.queue';
import { sendEmailDirect } from '../service/email.service';
import { logger } from '../utils/logger';

export const startEmailWorker = (): Worker<EmailJobData> => {
  const worker = new Worker<EmailJobData>(
    EMAIL_QUEUE_NAME,
    async (job) => {
      await sendEmailDirect(job.data.to, job.data.toName, job.data.subject, job.data.html);
    },
    { connection: createBullConnection() },
  );

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, to: job?.data.to, err }, 'Email job failed');
  });

  worker.on('completed', (job) => {
    logger.info({ jobId: job.id, to: job.data.to, subject: job.data.subject }, 'Email sent');
  });

  return worker;
};
