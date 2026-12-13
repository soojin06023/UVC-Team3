import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { RequestHandler } from 'express';
import { HttpError } from '../middleware/errorHandling.js';

// Webshop customers log in to the webshop itself (the ERD keeps password_hash on Customer).
// Tokens are "<customerId>.<expiry>.<hmac>", signed with TOKEN_SECRET; no extra dependency needed.

const secret = () => process.env.TOKEN_SECRET || 'dev-webshop-secret-change-in-production';
const TOKEN_DAYS = 7;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 32).toString('hex')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const actual = scryptSync(password, salt, 32);
  const expected = Buffer.from(hash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

const sign = (payload: string) => createHmac('sha256', secret()).update(payload).digest('base64url');

export function createToken(customerId: number, now = Date.now()): string {
  const payload = `${customerId}.${now + TOKEN_DAYS * 24 * 60 * 60 * 1000}`;
  return `${payload}.${sign(payload)}`;
}

/** Returns the customer id, or null when the token is invalid or expired. */
export function readToken(token: string, now = Date.now()): number | null {
  const [id, expires, signature] = token.split('.');
  if (!id || !expires || !signature) return null;
  const expected = Buffer.from(sign(`${id}.${expires}`));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (Number(expires) < now) return null;
  return Number(id) || null;
}

declare module 'express-serve-static-core' {
  interface Request {
    customerId?: number;
  }
}

/** Requires "Authorization: Bearer <token>" and sets req.customerId. */
export const requireCustomer: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization ?? '';
  const id = header.startsWith('Bearer ') ? readToken(header.slice(7)) : null;
  if (!id) return next(new HttpError(401, 'Please log in first'));
  req.customerId = id;
  next();
};
