import mongoose from 'mongoose';

import { connectDatabase, disconnectDatabase } from '../../src/config/database';
import { logger } from '../../src/utils/logger';

describe('database config', () => {
  it('connects to MongoDB, registers listeners once, and handles connection events', async () => {
    const handlers: Record<string, ((...args: unknown[]) => void) | undefined> = {};
    const onSpy = jest
      .spyOn(mongoose.connection, 'on')
      .mockImplementation((event: string | symbol, fn: (...args: unknown[]) => void) => {
        handlers[String(event)] = fn;
        return mongoose.connection;
      });
    const connectSpy = jest.spyOn(mongoose, 'connect').mockResolvedValue(mongoose);
    const infoSpy = jest.spyOn(logger, 'info').mockImplementation(() => undefined);
    const warnSpy = jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const errorSpy = jest.spyOn(logger, 'error').mockImplementation(() => undefined);

    await connectDatabase();

    expect(connectSpy).toHaveBeenCalledWith(process.env.MONGODB_URI);
    expect(onSpy).toHaveBeenCalledTimes(3);

    handlers.connected?.();
    expect(infoSpy).toHaveBeenCalled();

    handlers.disconnected?.();
    expect(warnSpy).toHaveBeenCalledWith('MongoDB disconnected');

    const connErr = new Error('socket closed');
    handlers.error?.(connErr);
    expect(errorSpy).toHaveBeenCalledWith({ err: connErr }, 'MongoDB connection error');

    // Second connect should not re-register listeners.
    await connectDatabase();
    expect(onSpy).toHaveBeenCalledTimes(3);
  });

  it('propagates connection failures', async () => {
    jest.spyOn(mongoose, 'connect').mockRejectedValueOnce(new Error('connection refused'));

    await expect(connectDatabase()).rejects.toThrow('connection refused');
  });

  it('disconnects from MongoDB', async () => {
    const disconnectSpy = jest.spyOn(mongoose, 'disconnect').mockResolvedValueOnce();

    await disconnectDatabase();

    expect(disconnectSpy).toHaveBeenCalledTimes(1);
  });
});
