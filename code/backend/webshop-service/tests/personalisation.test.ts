import { describe, it, expect } from 'vitest';
import { checkImage, checkPersonalisable, checkText, basketItemSchema } from '../src/domain/personalisation.js';
import { registerSchema } from '../src/domain/customer.js';
import { createToken, hashPassword, readToken, verifyPassword } from '../src/lib/auth.js';

const png = (bytes: number) => `data:image/png;base64,${Buffer.alloc(bytes).toString('base64')}`;

describe('content check: text (WS-02)', () => {
  it('approves a normal text', () => {
    expect(checkText('Happy birthday Lisa!')).toEqual({ approved: true });
  });

  it('rejects text over the limit', () => {
    expect(checkText('x'.repeat(61), 60)).toMatchObject({ approved: false });
    expect(checkText('x'.repeat(60), 60)).toEqual({ approved: true });
  });

  it('rejects blocked words, whatever the case', () => {
    expect(checkText('You are a NAZI')).toMatchObject({ approved: false, reason: expect.stringMatching(/content check/) });
  });
});

describe('content check: image (WS-02)', () => {
  it('approves a small PNG', () => {
    expect(checkImage(png(1000), 2 * 1024 * 1024)).toEqual({ approved: true });
  });

  it('rejects an image over the size limit', () => {
    expect(checkImage(png(3000), 2000)).toMatchObject({ approved: false, reason: expect.stringMatching(/at most/) });
  });

  it('rejects files that are not images', () => {
    expect(checkImage('data:application/pdf;base64,AAAA')).toMatchObject({ approved: false });
    expect(checkImage('https://example.com/cat.png')).toMatchObject({ approved: false });
  });
});

describe('basketItemSchema', () => {
  it('drops empty personalisation fields', () => {
    const r = basketItemSchema.parse({ sku: 'MUG-L-WHT', quantity: 1, customText: '  ', imageUrl: '' });
    expect(r.customText).toBeUndefined();
    expect(r.imageUrl).toBeUndefined();
  });

  it('rejects a quantity of 0', () => {
    expect(basketItemSchema.safeParse({ sku: 'MUG-L-WHT', quantity: 0 }).success).toBe(false);
  });
});

describe('registerSchema (WS-04)', () => {
  const base = { name: 'Petra', email: 'Petra@Example.com', phone: '+31 10 222 3344', password: 'supersecret1' };

  it('requires a company name for a business account', () => {
    expect(registerSchema.safeParse({ ...base, accountType: 'B2B' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, accountType: 'B2B', companyName: 'Bakker B.V.' }).success).toBe(true);
  });

  it('lower-cases the e-mail address', () => {
    const r = registerSchema.parse({ ...base, accountType: 'B2C' });
    expect(r.email).toBe('petra@example.com');
  });
});

describe('auth', () => {
  it('verifies the right password only', () => {
    const hash = hashPassword('supersecret1');
    expect(verifyPassword('supersecret1', hash)).toBe(true);
    expect(verifyPassword('wrong', hash)).toBe(false);
  });

  it('reads back a valid token and rejects a changed or expired one', () => {
    const now = Date.now();
    const token = createToken(42, now);
    expect(readToken(token, now)).toBe(42);
    expect(readToken(token.replace(/^42/, '43'), now)).toBeNull();
    expect(readToken(token, now + 8 * 24 * 60 * 60 * 1000)).toBeNull();
  });
});

describe('checkPersonalisable', () => {
  it('refuses text or a photo on a gift with a fixed design', () => {
    expect(checkPersonalisable(false, 'Hi')).toMatchObject({ approved: false });
    expect(checkPersonalisable(false)).toEqual({ approved: true });
    expect(checkPersonalisable(true, 'Hi')).toEqual({ approved: true });
  });
});
