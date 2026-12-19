import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { expireOverdueRequests } from '../src/services/requestLifecycle.js';

// Stores the expired transition for overdue open/matched requests in batches.
// Reads already treat them as expired; this records history, audit and notifications.
try {
  const { db } = await connectDatabase({ autoIndex: false });
  let total = 0;
  for (;;) {
    const { checked, expired } = await expireOverdueRequests({ limit: 100 });
    total += expired;
    if (checked < 100) break;
  }
  console.log(`Expired ${total} overdue request(s) in ${db.databaseName}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
