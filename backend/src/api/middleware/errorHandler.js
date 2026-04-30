import logger from '../../utils/logger.js';

export function errorHandler(err, req, res, _next) {
  const status = err.status || 500;
  const message = err.message || 'Internal server error';

  if (status >= 500) {
    logger.error({ err, req: { method: req.method, url: req.url } }, 'Server error');
  }

  res.status(status).json({
    error: { message, ...(err.details && { details: err.details }) },
  });
}
