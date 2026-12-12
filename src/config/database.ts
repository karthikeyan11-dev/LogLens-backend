import mongoose from 'mongoose';

import { logger } from '../utils/logger';
import { env } from './env';

let listenersRegistered = false;

const registerConnectionListeners = (): void => {
  if (listenersRegistered) {
    return;
  }
  listenersRegistered = true;

  mongoose.connection.on('connected', () => {
    logger.info({ db: mongoose.connection.name }, 'MongoDB connected successfully');
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected');
  });

  mongoose.connection.on('error', (error: unknown) => {
    logger.error({ err: error }, 'MongoDB connection error');
  });
};

export const connectDatabase = async (): Promise<void> => {
  registerConnectionListeners();
  await mongoose.connect(env.mongodbUri);
};

export const disconnectDatabase = async (): Promise<void> => {
  await mongoose.disconnect();
};
