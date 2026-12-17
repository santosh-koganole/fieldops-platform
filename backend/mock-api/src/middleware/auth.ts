import type { Request, RequestHandler } from 'express';
import type { Actor, UserRole } from '@fieldops/shared-types';
import { verifyToken } from '../auth/token';
import { AppError } from '../errors';

// Type-safe `req.actor` everywhere (declaration merging into Express's Request).
declare global {
  namespace Express {
    interface Request {
      actor?: Actor;
    }
  }
}

export const authenticate: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  const payload = token ? verifyToken(token) : null;
  if (!payload) throw new AppError('UNAUTHORIZED', 'Missing, invalid or expired token');

  req.actor = { id: payload.sub, role: payload.role };
  next();
};

export function currentActor(req: Request): Actor {
  if (!req.actor) throw new AppError('UNAUTHORIZED', 'Not authenticated');
  return req.actor;
}

export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!roles.includes(currentActor(req).role)) {
      throw new AppError('FORBIDDEN', `Requires role: ${roles.join(' or ')}`);
    }
    next();
  };
}