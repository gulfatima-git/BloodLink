import { Router } from 'express';
import { login, register } from '../controllers/auth.js';
import { asyncHandler } from '../middleware/async-handler.js';
import { authenticate } from '../middleware/auth.js';
import { getCurrentProfile } from '../services/currentProfile.js';
import { sendSuccess } from '../utils/response.js';
import { requireDatabase } from '../middleware/require-database.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, registerSchema } from '../validators/auth.js';

export const authRouter = Router();
authRouter.post('/register', validate(registerSchema), requireDatabase, asyncHandler(register));
authRouter.post('/login', validate(loginSchema), requireDatabase, asyncHandler(login));

authRouter.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => sendSuccess(res, await getCurrentProfile(req.user))),
);

// Sign-out acknowledgement. The client clears its bearer token.
authRouter.post('/logout', authenticate, (_req, res) => sendSuccess(res, { loggedOut: true }));
