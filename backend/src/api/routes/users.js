import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { query } from '../../config/database.js';
import { requireRole } from '../middleware/auth.js';
import { createError } from '../utils/errors.js';
import { auditLog } from '../../services/auditService.js';

export const usersRouter = Router();

// GET /api/v1/users  (admin only)
usersRouter.get('/', requireRole('admin'), async (req, res, next) => {
  try {
    const { rows } = await query(
      'SELECT id, email, full_name, role, avatar_url, created_at, last_login FROM users ORDER BY created_at DESC');
    res.json({ data: rows });
  } catch (err) { next(err); }
});

// GET /api/v1/users/me  — current user profile
usersRouter.get('/me', async (req, res, next) => {
  try {
    const { rows: [user] } = await query(
      'SELECT id, email, full_name, role, avatar_url, created_at, last_login FROM users WHERE id = $1',
      [req.user.id]);
    if (!user) return next(createError(404, 'User not found'));
    res.json({ data: user });
  } catch (err) { next(err); }
});

// POST /api/v1/users  (admin only)
const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  fullName: z.string().optional(),
  role: z.enum(['admin', 'engineer', 'viewer']).default('viewer'),
});

usersRouter.post('/', requireRole('admin'), async (req, res, next) => {
  try {
    const data = createUserSchema.parse(req.body);
    const hash = await bcrypt.hash(data.password, 10);
    const { rows: [user] } = await query(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES ($1,$2,$3,$4)
       RETURNING id, email, full_name, role, created_at`,
      [data.email.toLowerCase(), hash, data.fullName, data.role]);
    await auditLog({ userId: req.user.id, action: 'user.create', resource: 'user', resourceId: user.id });
    res.status(201).json({ data: user });
  } catch (err) {
    if (err instanceof z.ZodError) return next(createError(400, 'Validation error', err.issues));
    if (err.code === '23505') return next(createError(409, 'Email already in use'));
    next(err);
  }
});

// PATCH /api/v1/users/:id/role  (admin only)
usersRouter.patch('/:id/role', requireRole('admin'), async (req, res, next) => {
  try {
    const { role } = z.object({ role: z.enum(['admin', 'engineer', 'viewer']) }).parse(req.body);
    if (req.params.id === req.user.id) return next(createError(400, 'Cannot change your own role'));
    const { rows: [user] } = await query(
      'UPDATE users SET role = $1 WHERE id = $2 RETURNING id, email, role', [role, req.params.id]);
    if (!user) return next(createError(404, 'User not found'));
    await auditLog({ userId: req.user.id, action: 'user.role_change', resource: 'user', resourceId: req.params.id, metadata: { role } });
    res.json({ data: user });
  } catch (err) {
    if (err instanceof z.ZodError) return next(createError(400, 'Validation error', err.issues));
    next(err);
  }
});

// DELETE /api/v1/users/:id  (admin only)
usersRouter.delete('/:id', requireRole('admin'), async (req, res, next) => {
  try {
    if (req.params.id === req.user.id) return next(createError(400, 'Cannot delete yourself'));
    const { rowCount } = await query('DELETE FROM users WHERE id = $1', [req.params.id]);
    if (!rowCount) return next(createError(404, 'User not found'));
    await auditLog({ userId: req.user.id, action: 'user.delete', resource: 'user', resourceId: req.params.id });
    res.status(204).send();
  } catch (err) { next(err); }
});

// PATCH /api/v1/users/me/password
usersRouter.patch('/me/password', async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = z.object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(8),
    }).parse(req.body);
    const { rows: [user] } = await query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    if (!user || !(await bcrypt.compare(currentPassword, user.password_hash))) {
      return next(createError(401, 'Current password is incorrect'));
    }
    const hash = await bcrypt.hash(newPassword, 10);
    await query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, req.user.id]);
    await auditLog({ userId: req.user.id, action: 'user.password_change', ip: req.ip });
    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    if (err instanceof z.ZodError) return next(createError(400, 'Validation error', err.issues));
    next(err);
  }
});
