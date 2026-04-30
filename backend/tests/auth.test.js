import request from 'supertest';

// We test against a running instance; in CI, docker-compose test profile spins up deps.
// For unit testing, we mock the database and redis modules.

jest.mock('../../src/config/database.js', () => ({
  query: jest.fn(),
  connectDatabase: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/config/redis.js', () => ({
  connectRedis: jest.fn().mockResolvedValue(undefined),
  getRedisClient: jest.fn().mockReturnValue({
    setEx: jest.fn().mockResolvedValue('OK'),
    get: jest.fn().mockResolvedValue(null),
    exists: jest.fn().mockResolvedValue(0),
  }),
}));

import { query } from '../../src/config/database.js';
import bcrypt from 'bcryptjs';

// Lazy import app after mocks are set up
let app;
beforeAll(async () => {
  const mod = await import('../../src/index.js');
  app = mod.default || mod.app;
});

describe('POST /api/v1/auth/login', () => {
  it('returns 400 for invalid payload', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'notanemail', password: 'short' });
    expect(res.status).toBe(400);
  });

  it('returns 401 for unknown email', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@example.com', password: 'password123' });
    expect(res.status).toBe(401);
  });

  it('returns 401 for wrong password', async () => {
    const hash = await bcrypt.hash('correctpassword', 10);
    query.mockResolvedValueOnce({ rows: [{ id: 'uuid-1', email: 'user@test.com', password_hash: hash, role: 'viewer' }] });
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'user@test.com', password: 'wrongpassword' });
    expect(res.status).toBe(401);
  });

  it('returns accessToken and sets cookie on valid credentials', async () => {
    const hash = await bcrypt.hash('password123', 10);
    query
      .mockResolvedValueOnce({ rows: [{ id: 'uuid-1', email: 'admin@denison.local', password_hash: hash, role: 'admin' }] })
      .mockResolvedValueOnce({ rows: [] })  // INSERT refresh token
      .mockResolvedValueOnce({ rows: [] }); // UPDATE last_login
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@denison.local', password: 'password123' });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('accessToken');
    expect(res.body.user).toMatchObject({ email: 'admin@denison.local', role: 'admin' });
    expect(res.headers['set-cookie']).toBeDefined();
  });
});

describe('GET /api/v1/health', () => {
  it('returns ok', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});

describe('DELETE /api/v1/auth/logout', () => {
  it('clears the refresh token cookie', async () => {
    query.mockResolvedValueOnce({ rows: [] }); // SELECT refresh tokens
    const res = await request(app)
      .delete('/api/v1/auth/logout')
      .set('Cookie', 'refreshToken=some-token');
    expect(res.status).toBe(204);
  });
});
