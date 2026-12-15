// Use synthetic settings so the app can load without a real .env file.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/';
process.env.DB_NAME = 'bloodlink_test';
process.env.JWT_SECRET = 'synthetic-secret-used-only-by-local-tests';
process.env.BCRYPT_SALT_ROUNDS = '4';

process.env.CORS_ORIGINS = 'http://localhost:5173';
delete process.env.VERCEL;
