import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { query } from '../../config/database.js';
import { createError } from '../utils/errors.js';

import { auditLog } from '../../services/auditService.js';
import logger from '../../utils/logger.js';

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

// ── POST /api/v1/auth/login ────────────────────────────────────────────────
authRouter.post('/login', async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);

    const { rows } = await query(
      'SELECT id, email, password_hash, role FROM users WHERE email = $1',
      [email.toLowerCase()],
    );

    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return next(createError(401, 'Invalid credentials'));
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = uuidv4();
    const refreshTokenHash = await bcrypt.hash(refreshToken, 10);

    // Persist refresh token
    await query(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '7 days')`,
      [user.id, refreshTokenHash],
    );

    // Update last login
    await query('UPDATE users SET last_login = NOW() WHERE id = $1', [user.id]);

    await auditLog({ userId: user.id, action: 'auth.login', ip: req.ip });

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      accessToken,
      user: { id: user.id, email: user.email, role: user.role },
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return next(createError(400, 'Validation error', err.issues));
    }
    next(err);
  }
});

// ── POST /api/v1/auth/refresh ─────────────────────────────────────────────
authRouter.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = req.cookies;
    if (!refreshToken) return next(createError(401, 'No refresh token'));

    const { rows } = await query(
      `SELECT rt.id, rt.token_hash, u.id as user_id, u.email, u.role
       FROM refresh_tokens rt
       JOIN users u ON u.id = rt.user_id
       WHERE rt.expires_at > NOW()`,
    );

    const match = await Promise.all(
      rows.map(async (r) => ({
        ...r,
        valid: await bcrypt.compare(refreshToken, r.token_hash),
      })),
    ).then((results) => results.find((r) => r.valid));

    if (!match) return next(createError(401, 'Invalid or expired refresh token'));

    // Rotate token
    const newRefreshToken = uuidv4();
    const newHash = await bcrypt.hash(newRefreshToken, 10);
    await query(
      `UPDATE refresh_tokens SET token_hash = $1, expires_at = NOW() + INTERVAL '7 days'
       WHERE id = $2`,
      [newHash, match.id],
    );

    const accessToken = generateAccessToken({ id: match.user_id, email: match.email, role: match.role });

    res.cookie('refreshToken', newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({ accessToken });
  } catch (err) {
    next(err);
  }
});

// ── DELETE /api/v1/auth/logout ───────────────────────────────────────────
authRouter.delete('/logout', async (req, res, next) => {
  try {
    const { refreshToken } = req.cookies;
    if (refreshToken) {
      // Best-effort token revocation: delete all expired tokens + this one (matched by hash)
      const { rows } = await query('SELECT id, token_hash FROM refresh_tokens');
      for (const row of rows) {
        if (await bcrypt.compare(refreshToken, row.token_hash)) {
          await query('DELETE FROM refresh_tokens WHERE id = $1', [row.id]);
          break;
        }
      }
    }
    res.clearCookie('refreshToken');
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
function generateAccessToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '15m' },
  );
}
