import { AppError } from '../../src/utils/AppError';

describe('AppError', () => {
  it('creates errors via static factories', () => {
    const badRequest = AppError.badRequest('Invalid input', ['field is required']);
    expect(badRequest.statusCode).toBe(400);
    expect(badRequest.message).toBe('Invalid input');
    expect(badRequest.errors).toEqual(['field is required']);

    expect(AppError.unauthorized().statusCode).toBe(401);
    expect(AppError.forbidden().statusCode).toBe(403);
    expect(AppError.notFound().statusCode).toBe(404);
  });
});
