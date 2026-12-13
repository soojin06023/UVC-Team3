import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, HttpError } from '../middleware/errorHandling.js';
import { createToken, hashPassword, requireCustomer, verifyPassword } from '../lib/auth.js';
import { loginSchema, registerSchema } from '../domain/customer.js';

export const customersRouter = Router();

// Never send the password hash to the browser
export const publicCustomer = {
  id: true,
  accountType: true,
  name: true,
  companyName: true,
  email: true,
  phone: true,
  createdAt: true,
  addresses: true,
} as const;

// POST /customers/register  { accountType, name, companyName?, email, phone, password }
customersRouter.post(
  '/register',
  asyncHandler(async (req, res) => {
    const { password, ...data } = registerSchema.parse(req.body);
    if (await prisma.customer.findUnique({ where: { email: data.email } })) {
      throw new HttpError(409, 'An account with this e-mail already exists');
    }
    const customer = await prisma.customer.create({
      data: { ...data, companyName: data.accountType === 'B2B' ? data.companyName : null, passwordHash: hashPassword(password) },
      select: publicCustomer,
    });
    res.status(201).json({ token: createToken(customer.id), customer });
  }),
);

// POST /customers/login  { email, password }
customersRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const found = await prisma.customer.findUnique({ where: { email } });
    if (!found || !verifyPassword(password, found.passwordHash)) {
      throw new HttpError(401, 'E-mail or password is incorrect');
    }
    const customer = await prisma.customer.findUnique({ where: { id: found.id }, select: publicCustomer });
    res.json({ token: createToken(found.id), customer });
  }),
);

// GET /customers/me
customersRouter.get(
  '/me',
  requireCustomer,
  asyncHandler(async (req, res) => {
    const customer = await prisma.customer.findUnique({ where: { id: req.customerId }, select: publicCustomer });
    if (!customer) throw new HttpError(401, 'Please log in again');
    res.json(customer);
  }),
);
