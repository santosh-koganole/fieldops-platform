import crypto from 'node:crypto';
import type { UserRole } from '@fieldops/shared-types';
import { config } from '../config';

export interface TokenPayload {
  sub: string; // user id
  role: UserRole;
  exp: number; // expiry, epoch seconds
}

// JWT-shaped: base64url(payload).HMAC-SHA256(payload). Stateless: no server-side session lookup.
const sign = (data: string) => crypto.createHmac('sha256', config.tokenSecret).update(data).digest('base64url');

export function issueToken(sub: string, role: UserRole): { token: string; expiresAt: Date } {
  const exp = Math.floor(Date.now() / 1000) + config.tokenTtlSeconds;
  const payload: TokenPayload = { sub, role, exp };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return { token: `${body}.${sign(body)}`, expiresAt: new Date(exp * 1000) };
}

export function verifyToken(token: string): TokenPayload | null {
  const [body, signature] = token.split('.');
  if (!body || !signature) return null;

  const expected = Buffer.from(sign(body));
  const actual = Buffer.from(signature);
  // Constant-time comparison: doesn't leak how many characters matched.
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return null;

  const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
  return payload.exp * 1000 > Date.now() ? payload : null;
}