import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { projectModels } from './projectModels.js';

export async function createIndexes(onApplied = () => {}) {
  for (const Model of projectModels) {
    try {
      await Model.createIndexes();
    } catch (error) {
      const code = Number.isInteger(error.code) ? ` (MongoDB code ${error.code})` : '';
      throw new Error(`Could not create indexes for ${Model.collection.name}${code}`);
    }
    onApplied(Model.collection.name, Model.schema.indexes().length);
  }
}

if (import.meta.main) {
  try {
    let db;
    if (process.argv.includes('--bench')) {
      const { connectBench } = await import('./performance/scaleData.js');
      db = await connectBench();
    } else {
      db = (await connectDatabase({ autoIndex: false })).db;
    }
    console.log(`Creating or confirming indexes in ${db.databaseName}`);
    await createIndexes((name, count) => console.log(`Indexes ready: ${name} (${count} declared)`));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}
