import { Router } from 'express';
import { login, register } from '../controllers/auth.js';
import { asyncHandler } from '../middleware/async-handler.js';
import { requireDatabase } from '../middleware/require-database.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, registerSchema } from '../validators/auth.js';

export const authRouter = Router();
authRouter.post('/register', validate(registerSchema), requireDatabase, asyncHandler(register));
authRouter.post('/login', validate(loginSchema), requireDatabase, asyncHandler(login));
