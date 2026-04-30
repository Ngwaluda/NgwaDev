import 'dotenv/config';
import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import { Server as SocketIOServer } from 'socket.io';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';

import { typeDefs } from './api/graphql/schema.js';
import { resolvers } from './api/graphql/resolvers.js';
import { authRouter } from './api/routes/auth.js';
import { servicesRouter } from './api/routes/services.js';
import { deploymentsRouter } from './api/routes/deployments.js';
import { logsRouter } from './api/routes/logs.js';
import { alertsRouter } from './api/routes/alerts.js';
import { analysisRouter } from './api/routes/analysis.js';
import { auditRouter } from './api/routes/audit.js';
import { errorHandler } from './api/middleware/errorHandler.js';
import { rateLimiter } from './api/middleware/rateLimiter.js';
import { authenticateToken } from './api/middleware/auth.js';
import { usersRouter } from './api/routes/users.js';
import { initSocketHandlers } from './services/socketService.js';
import { startMetricsCollector } from './services/metricsCollector.js';
import { startAlertEvaluator } from './services/alertEvaluator.js';
import { connectDatabase } from './config/database.js';
import { connectRedis } from './config/redis.js';
import logger from './utils/logger.js';

const PORT = process.env.PORT || 4000;
const app = express();
const httpServer = http.createServer(app);

// ─── Socket.IO ───────────────────────────────────────────────────────────────
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
  },
});

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(pinoHttp({ logger }));
app.use(helmet({ contentSecurityPolicy: false }));
app.use(compression());
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  credentials: true,
}));
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/api/v1/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'denison-backend',
    version: process.env.npm_package_version || '1.0.0',
    timestamp: new Date().toISOString(),
  });
});

// ─── API Routes ───────────────────────────────────────────────────────────────
const authLimiter =
  process.env.NODE_ENV === 'production'
    ? rateLimiter({ windowMs: 15 * 60 * 1000, max: 20 })
    : rateLimiter({ windowMs: 60 * 1000, max: 500 });

app.use('/api/v1/auth', authLimiter, authRouter);
app.use('/api/v1/services', authenticateToken, servicesRouter);
app.use('/api/v1/deployments', deploymentsRouter); // webhook is public; other routes have auth inside
app.use('/api/v1/logs', authenticateToken, logsRouter);
app.use('/api/v1/alerts', authenticateToken, alertsRouter);
app.use('/api/v1/analysis', authenticateToken, analysisRouter);
app.use('/api/v1/audit', authenticateToken, auditRouter);
app.use('/api/v1/users', authenticateToken, usersRouter);

// ─── Apollo GraphQL ───────────────────────────────────────────────────────────
const apolloServer = new ApolloServer({ typeDefs, resolvers });

// ─── Bootstrap ───────────────────────────────────────────────────────────────
async function bootstrap() {
  try {
    await connectDatabase();
    await connectRedis();

    await apolloServer.start();
    app.use(
      '/graphql',
      cors({ origin: process.env.CORS_ORIGIN, credentials: true }),
      expressMiddleware(apolloServer, {
        context: async ({ req }) => ({ user: req.user }),
      }),
    );

    // Error handler must be last
    app.use(errorHandler);

    // Real-time handlers
    initSocketHandlers(io);

    // Background jobs
    startMetricsCollector(io);
    startAlertEvaluator(io);

    httpServer.listen(PORT, () => {
      logger.info(`🚀 Denison backend running on port ${PORT}`);
      logger.info(`📡 GraphQL at http://localhost:${PORT}/graphql`);
      logger.info(`🔌 WebSocket ready`);
    });
  } catch (err) {
    logger.error({ err }, 'Failed to bootstrap Denison backend');
    process.exit(1);
  }
}

bootstrap();

// ─── Graceful Shutdown ────────────────────────────────────────────────────────
process.on('SIGTERM', () => {
  logger.info('SIGTERM received — shutting down gracefully');
  httpServer.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });
});
