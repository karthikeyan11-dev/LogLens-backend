import type { Request } from 'express';

import type { components, operations } from './api.generated';

export type { components, operations };

type ExtractRequestBody<Op> = Op extends {
  requestBody: { content: { 'application/json': infer B } };
}
  ? B
  : Op extends { requestBody?: { content: { 'application/json': infer B } } }
    ? B | undefined
    : never;

type ExtractPathParams<Op> = Op extends { parameters: { path: infer P } }
  ? P
  : Record<string, never>;

type ExtractQueryParams<Op> = Op extends { parameters: { query?: infer Q } }
  ? Exclude<Q, undefined>
  : Record<string, never>;

type ExtractResponseBody<R> = R extends { content: { 'application/json': infer B } } ? B : never;

type StatusResponseMap<Op> = Op extends { responses: infer R }
  ? { [S in keyof R & number]: ExtractResponseBody<R[S]> }
  : never;

export type TypedRequest = {
  [O in keyof operations]: Omit<Request, 'params' | 'body' | 'query'> & {
    params: ExtractPathParams<operations[O]>;
    body: ExtractRequestBody<operations[O]>;
    query: ExtractQueryParams<operations[O]>;
  };
};

export type TypedResponses = {
  [O in keyof operations]: StatusResponseMap<operations[O]>;
};
