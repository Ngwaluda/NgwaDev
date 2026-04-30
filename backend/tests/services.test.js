import request from 'supertest';
import jwt from 'jsonwebtoken';

jest.mock('../../src/config/database.js', () => ({ query: jest.fn(), connectDatabase: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../../src/config/redis.js', () => ({ connectRedis: jest.fn().mockResolvedValue(undefined), getRedisClient: jest.fn().mockReturnValue({ setEx: jest.fn(), get: jest.fn().mockResolvedValue(null) }) }));

import { query } from '../../src/config/database.js';

let app;
const adminToken = jwt.sign({ id: 'user-1', email: 'admin@denison.local', role: 'admin' }, process.env.JWT_SECRET || 'test-secret');
const viewerToken = jwt.sign({ id: 'user-2', email: 'viewer@test.com', role: 'viewer' }, process.env.JWT_SECRET || 'test-secret');

beforeAll(async () => { const m = await import('../../src/index.js'); app = m.default || m.app; });

const mockService = { id: 'svc-1', name: 'api-gateway', environment: 'prod', cluster: 'prod-eks', namespace: 'api', status: 'healthy', tags: [] };

describe('GET /api/v1/services', () => {
  it('requires authentication', async () => {
    const res = await request(app).get('/api/v1/services');
    expect(res.status).toBe(401);
  });

  it('returns list of services', async () => {
    query.mockResolvedValueOnce({ rows: [mockService] });
    const res = await request(app).get('/api/v1/services').set('Authorization', `Bearer ${viewerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].name).toBe('api-gateway');
  });

  it('filters by environment', async () => {
    query.mockResolvedValueOnce({ rows: [mockService] });
    const res = await request(app).get('/api/v1/services?environment=prod').set('Authorization', `Bearer ${viewerToken}`);
    expect(res.status).toBe(200);
  });
});

describe('POST /api/v1/services', () => {
  it('returns 403 for viewer role', async () => {
    const res = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ name: 'new-svc', environment: 'dev', cluster: 'dev-eks' });
    expect(res.status).toBe(403);
  });

  it('creates service for admin', async () => {
    query.mockResolvedValueOnce({ rows: [mockService] }).mockResolvedValueOnce({ rows: [] });
    const res = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'api-gateway', environment: 'prod', cluster: 'prod-eks', namespace: 'api' });
    expect(res.status).toBe(201);
  });

  it('returns 400 for invalid payload', async () => {
    const res = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: '' });
    expect(res.status).toBe(400);
  });
});

describe('GET /api/v1/services/:id', () => {
  it('returns 404 for unknown id', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    const res = await request(app).get('/api/v1/services/nonexistent').set('Authorization', `Bearer ${viewerToken}`);
    expect(res.status).toBe(404);
  });

  it('returns service', async () => {
    query.mockResolvedValueOnce({ rows: [mockService] });
    const res = await request(app).get('/api/v1/services/svc-1').set('Authorization', `Bearer ${viewerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe('svc-1');
  });
});
