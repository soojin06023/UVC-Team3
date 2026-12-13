import { z } from 'zod';

export const ACCOUNT_TYPES = ['B2B', 'B2C'] as const;

// WS-04: at sign-up a customer chooses business (B2B) or private (B2C) and enters e-mail and phone
export const registerSchema = z
  .object({
    accountType: z.enum(ACCOUNT_TYPES, { message: 'Choose a business (B2B) or private (B2C) account' }),
    name: z.string().trim().min(1, 'Name is required').max(100),
    companyName: z.string().trim().max(120).optional().transform((v) => v || undefined),
    email: z.string().trim().toLowerCase().email('Enter a valid e-mail address'),
    phone: z.string().trim().min(6, 'Enter a phone number').max(30),
    password: z.string().min(8, 'Password must be at least 8 characters').max(200),
  })
  .refine((v) => v.accountType === 'B2C' || !!v.companyName, {
    message: 'Company name is required for a business account',
    path: ['companyName'],
  });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid e-mail address'),
  password: z.string().min(1, 'Password is required'),
});
