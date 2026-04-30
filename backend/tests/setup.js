process.env.JWT_SECRET = 'test-jwt-secret-at-least-32-chars-long';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-at-least-32-chars';
process.env.DATABASE_URL = 'postgresql://denison:test@localhost:5432/denison_test';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.NODE_ENV = 'test';
process.env.AGENT_URL = 'http://localhost:5000';
process.env.WEBHOOK_SECRET = 'test-webhook-secret';
