import jwt from 'jsonwebtoken';
import { createError } from '../utils/errors.js';

/**
 * Verifies the JWT access token from the Authorization header.
 * Attaches the decoded user payload to req.user.
 */
export function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ')
    ? authHeader.slice(7)
    : null;

  if (!token) {
    return next(createError(401, 'Authentication required'));
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = payload;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(createError(401, 'Access token expired'));
    }
    return next(createError(401, 'Invalid access token'));
  }
}

/**
 * Role-based access control middleware factory.
 * Usage: requireRole('admin') or requireRole('admin', 'engineer')
 */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(createError(401, 'Authentication required'));
    }
    if (!roles.includes(req.user.role)) {
      return next(createError(403, `Insufficient permissions. Required: ${roles.join(' or ')}`));
    }
    next();
  };
}

/**
 * Validates a static API key for service-to-service webhook calls.
 */
export function requireApiKey(req, res, next) {
  const key = req.headers['x-api-key'];
  if (!key || key !== process.env.WEBHOOK_SECRET) {
    return next(createError(403, 'Invalid or missing API key'));
  }
  next();
}
