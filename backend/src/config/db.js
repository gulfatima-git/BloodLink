import mongoose from 'mongoose';
import { config } from './env.js';

const cacheKey = Symbol.for('bloodlink.mongoose');
const cache = (globalThis[cacheKey] ??= { promise: null });

if (!cache.listenersAttached) {
  cache.listenersAttached = true;

  mongoose.connection.on('connected', () => console.log('MongoDB connected'));
  mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected'));
  mongoose.connection.on('error', () => console.error('MongoDB connection error'));
}

export async function connectDatabase({
  autoIndex = config.NODE_ENV !== 'production' && process.env.VERCEL !== '1',
} = {}) {
  if (cache.promise) return cache.promise;

  cache.promise = mongoose
    .connect(config.MONGODB_URI, {
      dbName: config.DB_NAME,
      autoIndex,
      autoCreate: autoIndex,
      maxPoolSize: 5,
      serverSelectionTimeoutMS: 5000,
    })
    .then((instance) => instance.connection)
    .catch((error) => {
      cache.promise = null;
      throw new Error(describeConnectionFailure(error));
    });

  return cache.promise;
}

export async function disconnectDatabase() {
  try {
    await cache.promise;
  } catch {
    // An unsuccessful connection attempt still needs cleanup.
  }

  try {
    await mongoose.disconnect();
  } finally {
    cache.promise = null;
  }
}

function describeConnectionFailure(error) {
  const failures = [error, error.cause];
  for (const server of error.reason?.servers?.values() ?? []) {
    failures.push(server.error, server.error?.cause);
  }

  const authenticationFailed = failures.some(
    (failure) =>
      failure?.code === 18 || /bad auth|authentication failed/i.test(failure?.message ?? ''),
  );
  if (authenticationFailed) {
    return 'MongoDB authentication failed. Check the Atlas database username and password.';
  }
  if (failures.some((failure) => ['querySrv', 'queryTxt'].includes(failure?.syscall))) {
    return 'MongoDB DNS lookup failed. Check SRV/TXT resolution for the Atlas cluster.';
  }
  if (error.name === 'MongoParseError') {
    return 'Invalid MongoDB connection string. Check MONGODB_URI in backend/.env.';
  }
  if (error.name === 'MongooseServerSelectionError' || error.name === 'MongoServerSelectionError') {
    return 'MongoDB server selection failed. Check your network and the Atlas IP access list.';
  }
  return 'Unable to connect to MongoDB.';
}
