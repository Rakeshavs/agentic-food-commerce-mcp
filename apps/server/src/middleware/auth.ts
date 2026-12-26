import type { NextFunction, Request, Response } from 'express';
import { verifyToken } from '../utils/auth.js';
import { getStore } from '../store/index.js';

export interface AuthenticatedRequest extends Request {
  userId?: string;
  userEmail?: string;
  bearerToken?: string;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Missing Authorization: Bearer <token> header.',
      });
      return;
    }

    const token = authHeader.slice(7).trim();
    const payload = verifyToken(token);
    if (!payload) {
      res.status(401).json({
        error: 'INVALID_TOKEN',
        message: 'Bearer token is invalid or expired.',
      });
      return;
    }

    const user = await getStore().findUserById(payload.sub);
    if (!user) {
      res.status(401).json({
        error: 'USER_NOT_FOUND',
        message: 'Authenticated user no longer exists.',
      });
      return;
    }

    req.userId = user.id;
    req.userEmail = user.email;
    req.bearerToken = token;
    next();
  } catch (err) {
    res.status(500).json({
      error: 'AUTH_ERROR',
      message: err instanceof Error ? err.message : 'Authentication failed.',
    });
  }
}
