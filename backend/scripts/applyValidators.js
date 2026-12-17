import { isDeepStrictEqual } from 'node:util';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { collectionSchemas } from '../src/config/collection-validators.js';

function matchesValidator(actual = {}, expected) {
  return (
    (actual.validationLevel ?? 'strict') === expected.validationLevel &&
    (actual.validationAction ?? 'error') === expected.validationAction &&
    isDeepStrictEqual(actual.validator, expected.validator)
  );
}

export async function applyValidators(db, onResult = () => {}) {
  for (const [name, schema] of Object.entries(collectionSchemas)) {
    const options = {
      validator: { $jsonSchema: schema },
      validationLevel: 'strict',
      validationAction: 'error',
    };
    let operation = 'listCollections';
    try {
      let existing = await db.listCollections({ name }).next();
      if (!existing) {
        operation = 'createCollection';
        try {
          await db.createCollection(name, options);
          onResult(name, 'applied');
          continue;
        } catch (error) {
          // A concurrent installer may have created the collection.
          if (error.code !== 48) throw error;
          operation = 'listCollections';
          existing = await db.listCollections({ name }).next();
          if (!existing) throw error;
        }
      }
      if (matchesValidator(existing.options, options)) {
        onResult(name, 'already current');
        continue;
      }
      operation = 'collMod';
      await db.command({ collMod: name, ...options });
      onResult(name, 'applied');
    } catch (error) {
      const code = Number.isInteger(error.code) ? ` (MongoDB code ${error.code})` : '';
      const denied =
        error.code === 13 ||
        /not authorized|not allowed|access denied|insufficient privilege/i.test(
          error.message ?? '',
        );
      const hint =
        denied && operation === 'collMod'
          ? ' The database user needs collMod permission on this collection.'
          : '';
      throw new Error(`Could not apply validation to ${name} via ${operation}${code}.${hint}`);
    }
  }
}

if (import.meta.main) {
  try {
    const connection = await connectDatabase();
    console.log(`Applying collection validators in ${connection.db.databaseName}`);
    await applyValidators(connection.db, (name, result) =>
      console.log(`Validator ${result}: ${name}`),
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}
