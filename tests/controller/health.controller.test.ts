import express from 'express';

import { getHealth } from '../../src/controller/health.controller';
import type { TypedRequest } from '../../src/types/api';
import type { TypedResponse } from '../../src/types/express';

describe('health controller', () => {
  it('returns 200 with ok status', () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const res = Object.assign(Object.create(express.response) as TypedResponse<'getHealth'>, {
      status,
    });

    getHealth({} as TypedRequest['getHealth'], res);

    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith({ status: 'ok' });
  });
});
