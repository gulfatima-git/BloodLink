import app from './app.js';
import { config } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';

const port = config.PORT;

try {
  await connectDatabase();

  const server = app.listen(port, '127.0.0.1', () => {
    console.log(`BloodLink API listening at http://127.0.0.1:${port}`);
  });

  server.once('error', async () => {
    console.error('Unable to start the BloodLink API');
    process.exitCode = 1;
    await closeDatabase();
  });

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => server.close(closeDatabase));
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
  await closeDatabase();
}

async function closeDatabase() {
  try {
    await disconnectDatabase();
  } catch {
    console.error('Unable to close the MongoDB connection');
    process.exitCode = 1;
  }
}
