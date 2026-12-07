import { describe, it, expect, vi } from 'vitest';
import { matchesServiceKey, canMonitor, fetchAuthUser } from '../src/middleware/access.js';
const user = { id: 1, email: 'student@example.com', role: 'USER' as const };
describe('access control', () => {
  it('rejects short or missing service keys', () => {
    expect(matchesServiceKey('short', 'short')).toBe(false);
    expect(matchesServiceKey(undefined, 'a'.repeat(32))).toBe(false);
  });
  it('compares valid service keys', () => {
    expect(matchesServiceKey('a'.repeat(32), 'a'.repeat(32))).toBe(true);
    expect(matchesServiceKey('b'.repeat(32), 'a'.repeat(32))).toBe(false);
  });
  it('only allows approved users or admins to monitor', () => {
    expect(canMonitor(user, [])).toBe(false);
    expect(canMonitor(user, [user.email])).toBe(true);
    expect(canMonitor({ ...user, role: 'ADMIN' }, [])).toBe(true);
  });
  it('rejects missing bearer credentials', async () => {
    const f = vi.fn();
    await expect(fetchAuthUser(undefined, 'http://auth', f)).rejects.toMatchObject({ status: 401 });
    expect(f).not.toHaveBeenCalled();
  });
  it('uses the auth service and returns verified user data', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ user })));
    await expect(fetchAuthUser('Bearer example', 'http://auth', f)).resolves.toEqual(user);
    expect(f).toHaveBeenCalledWith(
      'http://auth/auth/me',
      expect.objectContaining({ headers: { Authorization: 'Bearer example' } }),
    );
  });
  it('rejects expired or invalid credentials', async () => {
    await expect(
      fetchAuthUser(
        'Bearer expired',
        'http://auth',
        vi.fn(async () => new Response(null, { status: 401 })),
      ),
    ).rejects.toMatchObject({ status: 401 });
  });
  it('fails closed if the auth service is unavailable', async () => {
    await expect(
      fetchAuthUser(
        'Bearer example',
        'http://auth',
        vi.fn(async () => {
          throw new Error('offline');
        }),
      ),
    ).rejects.toMatchObject({ status: 503 });
  });
  it('rejects malformed auth responses', async () => {
    await expect(
      fetchAuthUser(
        'Bearer example',
        'http://auth',
        vi.fn(async () => new Response('{}')),
      ),
    ).rejects.toMatchObject({ status: 503 });
  });
});
