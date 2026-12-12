import type { NextFunction, Response } from 'express';

import type { operations, TypedResponses } from './api';

export type TypedResponse<O extends keyof operations> = Omit<Response, 'status' | 'json'> & {
  status<S extends keyof TypedResponses[O] & number>(
    code: S,
  ): Omit<Response, 'json'> & {
    json(body: TypedResponses[O][S]): Response;
  };
};

export type TypedNext = NextFunction;
