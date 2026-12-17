import { parseArgs } from 'node:util';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { config } from '../src/config/env.js';
import { projectModels } from './projectModels.js';

export const resetOptions = Object.freeze({
  confirm: { type: 'boolean' },
  'force-prod': { type: 'boolean' },
});

export function requireResetConfirmation(flags, mode = config.NODE_ENV) {
  if (!flags.confirm) throw new Error('Reset requires an explicit --confirm flag');
  if (mode === 'production' && !flags['force-prod']) {
    throw new Error('Reset in production also requires --force-prod');
  }
}

export async function resetProjectCollections(db, flags, onDropped = () => {}) {
  requireResetConfirmation(flags);
  for (const Model of [...projectModels].reverse()) {
    const name = Model.collection.name;
    try {
      await db.dropCollection(name);
      onDropped(name);
    } catch (error) {
      // NamespaceNotFound means the collection has already been dropped or was never seeded.
      if (error.code === 26) continue;
      const code = Number.isInteger(error.code) ? ` (MongoDB code ${error.code})` : '';
      throw new Error(`Could not drop ${name}${code}`);
    }
  }
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({ options: resetOptions });
    requireResetConfirmation(values);
    const connection = await connectDatabase({ autoIndex: false });
    console.log(`Resetting BloodLink dataset collections in ${connection.db.databaseName}`);
    await resetProjectCollections(connection.db, values, (name) => console.log(`Dropped: ${name}`));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}
