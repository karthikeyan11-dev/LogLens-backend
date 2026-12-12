import cors from 'cors';
import express, { type Express } from 'express';

export const createApp = (): Express => {
  const app = express();
  app.use(cors());
  app.use(express.json());
  return app;
};
