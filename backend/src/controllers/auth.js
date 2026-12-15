import { loginAccount, registerAccount } from '../services/auth.js';
import { sendSuccess } from '../utils/response.js';

export async function register(_req, res) {
  return sendSuccess(res, await registerAccount(res.locals.validated.body), { statusCode: 201 });
}

export async function login(_req, res) {
  return sendSuccess(res, await loginAccount(res.locals.validated.body));
}
