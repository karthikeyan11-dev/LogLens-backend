export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

export const HTTP_METHODS = new Set<HttpMethod>(['get', 'post', 'put', 'patch', 'delete']);
export const API_PREFIX = '/api';
export const BYTES_PER_MB = 1024 * 1024;
