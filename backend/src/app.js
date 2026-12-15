import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { config } from './config/env.js';
import { authRateLimit } from './middleware/auth-rate-limit.js';
import { errorHandler, notFound } from './middleware/errors.js';
import { rejectUnsafeInput } from './middleware/reject-unsafe-input.js';
import { apiRouter } from './routes/index.js';
import { sendSuccess } from './utils/response.js';

const app = express();

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: config.CORS_ORIGINS, credentials: false, preflightContinue: true }));
app.options('/api/v1/{*path}', (_req, res) => sendSuccess(res, null));

if (config.NODE_ENV === 'development' && ['info', 'debug'].includes(config.LOG_LEVEL)) {
  app.use(morgan(':method :status :response-time ms'));
}

app.use(
  '/api/v1/auth',
  (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    return next();
  },
  authRateLimit,
);
app.use(express.json({ limit: '100kb' }));
app.use(rejectUnsafeInput);
app.use('/api/v1', apiRouter);
app.use(notFound);
app.use(errorHandler);

export default app;
