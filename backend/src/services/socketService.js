import logger from '../utils/logger.js';

export function initSocketHandlers(io) {
  io.use((socket, next) => {
    // Optionally verify JWT on WS connection
    next();
  });

  io.on('connection', (socket) => {
    logger.debug({ socketId: socket.id }, 'WebSocket client connected');

    // Client joins the global room by default
    socket.join('global');

    // Client subscribes to a specific service feed
    socket.on('subscribe:service', ({ serviceId }) => {
      if (serviceId) {
        socket.join(`service:${serviceId}`);
        logger.debug({ socketId: socket.id, serviceId }, 'Client subscribed to service');
      }
    });

    socket.on('unsubscribe:service', ({ serviceId }) => {
      if (serviceId) socket.leave(`service:${serviceId}`);
    });

    socket.on('disconnect', (reason) => {
      logger.debug({ socketId: socket.id, reason }, 'WebSocket client disconnected');
    });
  });

  logger.info('🔌 Socket.IO handlers initialised');
}

// Helper used by other services to emit events
export function emitToRoom(io, room, event, data) {
  io.to(room).emit(event, data);
}
