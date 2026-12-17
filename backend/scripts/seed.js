import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { parseArgs } from 'node:util';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { config } from '../src/config/env.js';
import { User } from '../src/models/index.js';
import { applyValidators } from './applyValidators.js';
import { createIndexes } from './createIndexes.js';
import { projectModels } from './projectModels.js';
import { requireResetConfirmation, resetOptions, resetProjectCollections } from './reset.js';

async function readDataset() {
  const allIds = new Set();
  const dataset = [];
  for (const Model of projectModels) {
    const name = Model.collection.name;
    let rows;
    try {
      const content = await readFile(new URL(`data/${name}.json`, import.meta.url), 'utf8');
      rows = JSON.parse(content);
    } catch {
      throw new Error(`Cannot read scripts/data/${name}.json. Run the fixture generator first.`);
    }
    if (!Array.isArray(rows)) throw new Error(`Expected an array in ${name}.json`);
    for (const [index, row] of rows.entries()) {
      const id = row?._id;
      if (typeof id !== 'string' || !/^[a-f0-9]{24}$/.test(id) || allIds.has(id)) {
        throw new Error(`Invalid or duplicate _id in ${name}.json at row ${index + 1}`);
      }
      allIds.add(id);
    }
    dataset.push({ Model, name, rows });
  }
  return dataset;
}

async function findExistingIds(Model, ids, session) {
  const query = Model.find({ _id: { $in: ids } })
    .select('_id')
    .lean();
  if (session) query.session(session);
  return new Set((await query).map(({ _id }) => String(_id)));
}

async function prepareDocuments(dataset, skipExistingUsers) {
  for (const batch of dataset) {
    const { Model, name, rows } = batch;
    batch.entries = [];
    if (Model === User) {
      const hashesNeeded = rows.filter(({ _id }) => !skipExistingUsers.has(_id)).length;
      console.log(`Hashing demo passwords for ${hashesNeeded} new fixture accounts`);
    }
    let hashed = 0;
    for (const [index, row] of rows.entries()) {
      const id = new mongoose.Types.ObjectId(row._id);
      if (Model === User && skipExistingUsers.has(row._id)) {
        batch.entries.push({ id });
        continue;
      }

      const { demoPassword, ...fields } = row;
      if (Model === User) {
        if (
          typeof demoPassword !== 'string' ||
          !demoPassword.includes('SYNTHETIC ONLY') ||
          Buffer.byteLength(demoPassword) > 72
        ) {
          throw new Error(`Invalid synthetic password in ${name}.json at row ${index + 1}`);
        }
        fields.passwordHash = await bcrypt.hash(demoPassword, config.BCRYPT_SALT_ROUNDS);
        hashed += 1;
        if (hashed % 100 === 0) console.log(`Hashed ${hashed} demo passwords`);
      }

      // Hydration casts fixture IDs and dates as persisted records, including past request expiries.
      const doc = Model.hydrate({ ...fields, _id: id });
      try {
        await doc.validate();
      } catch (error) {
        const paths = Object.keys(error.errors ?? {}).join(', ');
        throw new Error(`Invalid ${name}.json at row ${index + 1}${paths ? `: ${paths}` : ''}`);
      }
      batch.entries.push({ id, document: doc.toObject({ transform: false }) });
    }
  }
}

async function insertDataset(connection, dataset) {
  const session = await connection.startSession();
  try {
    return await session.withTransaction(async () => {
      const summary = [];
      for (const { Model, name, entries } of dataset) {
        const existing = await findExistingIds(
          Model,
          entries.map(({ id }) => id),
          session,
        );
        const pending = entries.filter(({ id }) => !existing.has(String(id)));
        if (pending.some(({ document }) => document === undefined)) {
          throw new Error(
            'An existing fixture user disappeared while seeding. Retry npm run seed.',
          );
        }
        if (pending.length) {
          await Model.insertMany(
            pending.map(({ document }) => document),
            {
              session,
              lean: true, // Documents were already cast and validated; preserve fixture timestamps.
              ordered: false,
            },
          );
        }
        summary.push({ name, inserted: pending.length, existing: existing.size });
      }
      return summary;
    });
  } finally {
    await session.endSession();
  }
}

async function configureDataset(connection) {
  await applyValidators(connection.db, (name, result) =>
    console.log(`Validator ${result}: ${name}`),
  );
  await createIndexes((name) => console.log(`Indexes ready: ${name}`));
}

if (import.meta.main) {
  try {
    const { values: flags } = parseArgs({
      options: { ...resetOptions, reset: { type: 'boolean' } },
    });
    if (flags.reset) requireResetConfirmation(flags);

    const dataset = await readDataset();
    const connection = await connectDatabase({ autoIndex: false });
    const hello = await connection.db.command({ hello: 1 });
    if (!hello.setName && hello.msg !== 'isdbgrid') {
      throw new Error('Seeding uses a transaction and requires Atlas or a MongoDB replica set');
    }
    console.log(`Preparing BloodLink synthetic fixtures for ${connection.db.databaseName}`);
    if (!flags.reset) await configureDataset(connection);

    const existingUsers = flags.reset
      ? new Set()
      : await findExistingIds(
          User,
          dataset[0].rows.map(({ _id }) => _id),
        );
    await prepareDocuments(dataset, existingUsers);

    if (flags.reset) {
      console.log(`Resetting BloodLink dataset collections in ${connection.db.databaseName}`);
      await resetProjectCollections(connection.db, flags, (name) =>
        console.log(`Dropped: ${name}`),
      );
      await configureDataset(connection);
    }
    const summary = await insertDataset(connection, dataset);
    for (const { name, inserted, existing } of summary) {
      console.log(
        `${name}: ${inserted} inserted, ${existing} existing, ${inserted + existing} fixture records`,
      );
    }
  } catch (error) {
    // Database driver errors may contain record bodies. Only report the numeric code.
    const message = Number.isInteger(error.code)
      ? `Database rejected the seed (MongoDB code ${error.code}).`
      : error.message;
    console.error(message);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}
