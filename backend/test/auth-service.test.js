import { expect, test } from '@jest/globals';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../src/config/env.js';
import { User } from '../src/models/index.js';
import {
  comparePassword,
  hashPassword,
  signToken,
  verifyToken,
} from '../src/services/authService.js';

const user = {
  id: '660000000000000000000001',
  role: 'donor',
  accountStatus: 'active',
  email: 'demo@example.test',
};

test('bcrypt uses a different salt each time and honors the configured cost', async () => {
  const password = 'Synthetic-Strong-123!';
  const [first, second] = await Promise.all([hashPassword(password), hashPassword(password)]);
  expect(first).not.toBe(second);
  expect(bcrypt.getRounds(first)).toBe(config.BCRYPT_SALT_ROUNDS);
  await expect(comparePassword(password, first)).resolves.toBe(true);
  await expect(comparePassword(password, second)).resolves.toBe(true);
  await expect(comparePassword('wrong', first)).resolves.toBe(false);
});

test('access tokens contain only required application claims and JWT timestamps', () => {
  const claims = verifyToken(signToken(user));
  expect(claims).toEqual({
    sub: user.id,
    role: user.role,
    accountStatus: user.accountStatus,
    iat: expect.any(Number),
    exp: expect.any(Number),
  });
});

test('rejects a tampered token signature', () => {
  const [header, body, signature] = signToken(user).split('.');
  const changed = (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1);
  expect(() => verifyToken([header, body, changed].join('.'))).toThrow(jwt.JsonWebTokenError);
});

test('rejects an expired token even with a valid signature', () => {
  const expired = jwt.sign(
    { role: user.role, accountStatus: user.accountStatus },
    config.JWT_SECRET,
    { subject: user.id, expiresIn: -10, algorithm: 'HS256' },
  );
  expect(() => verifyToken(expired)).toThrow(jwt.TokenExpiredError);
});

test('rejects an otherwise valid token signed with a different algorithm', () => {
  const token = jwt.sign(
    { role: user.role, accountStatus: user.accountStatus },
    config.JWT_SECRET,
    {
      subject: user.id,
      expiresIn: '1h',
      algorithm: 'HS384',
    },
  );
  expect(() => verifyToken(token)).toThrow(jwt.JsonWebTokenError);
});

test('password hashes are excluded by default and from user JSON', () => {
  expect(User.schema.path('passwordHash').options.select).toBe(false);
  expect(new User({ passwordHash: 'test-hash' }).toJSON()).not.toHaveProperty('passwordHash');
});
