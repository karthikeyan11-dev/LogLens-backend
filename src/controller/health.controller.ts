import type { TypedRequest } from '../types/api';
import type { TypedResponse } from '../types/express';

export const getHealth = (
  _req: TypedRequest['getHealth'],
  res: TypedResponse<'getHealth'>,
): void => {
  res.status(200).json({ status: 'ok' });
};
