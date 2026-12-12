import type { Request, RequestHandler } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { asyncHandler, HttpError } from './errorHandling.js';

const userSchema = z.object({
  id: z.number().int().positive(),
  email: z.string().email(),
  role: z.enum(['USER', 'ADMIN']),
});
export type AuthUser = z.infer<typeof userSchema>;
const replySchema = z.object({ user: userSchema });

export function matchesServiceKey(
  candidate: string | undefined,
  expected: string | undefined,
): boolean {
  if (!candidate || !expected || expected.length < 24) return false;
  const a = Buffer.from(candidate),
    b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
export function canMonitor(user: AuthUser, emails: string[]): boolean {
  return (
    user.role === 'ADMIN' ||
    emails.some((email) => email.toLowerCase() === user.email.toLowerCase())
  );
}
export async function fetchAuthUser(
  header: string | undefined,
  baseUrl: string,
  fetcher: typeof fetch = fetch,
): Promise<AuthUser> {
  if (!header || !/^Bearer [^\s]+$/.test(header))
    throw new HttpError(401, 'UNAUTHENTICATED', 'A bearer token is required');
  let response: Response;
  try {
    response = await fetcher(`${baseUrl.replace(/\/$/, '')}/auth/me`, {
      headers: { Authorization: header },
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
    });
  } catch {
    throw new HttpError(503, 'AUTH_UNAVAILABLE', 'Authentication service is unavailable');
  }
  if ([401, 403, 404].includes(response.status))
    throw new HttpError(401, 'UNAUTHENTICATED', 'Invalid or expired token');
  if (!response.ok)
    throw new HttpError(503, 'AUTH_UNAVAILABLE', 'Authentication service is unavailable');
  const result = replySchema.safeParse(await response.json().catch(() => null));
  if (!result.success)
    throw new HttpError(503, 'AUTH_UNAVAILABLE', 'Invalid authentication response');
  return result.data.user;
}
function serviceKey(req: Request): boolean {
  return matchesServiceKey(req.get('x-service-key'), process.env.SUPPLIER_SERVICE_KEY);
}
export const requireService: RequestHandler = (req, _res, next) => {
  if (!serviceKey(req))
    return next(new HttpError(401, 'UNAUTHENTICATED', 'A valid service key is required'));
  next();
};
function humanAccess(adminOnly: boolean, allowService: boolean): RequestHandler {
  return asyncHandler(async (req, _res, next) => {
    if (allowService && serviceKey(req)) {
      next();
      return;
    }
    const user = await fetchAuthUser(
      req.get('authorization'),
      process.env.AUTH_SERVICE_URL || 'http://127.0.0.1:4001',
    );
    const emails = (
      process.env.MONITOR_EMAILS ??
      (process.env.NODE_ENV === 'production' ? '' : 'student@example.com')
    )
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (adminOnly ? user.role !== 'ADMIN' : !canMonitor(user, emails))
      throw new HttpError(403, 'FORBIDDEN', 'Insufficient permissions');
    next();
  });
}
export const requireMonitor = humanAccess(false, true);
export const requireAdmin = humanAccess(true, false);
