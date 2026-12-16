import { existsSync } from 'node:fs';
import mongoose from 'mongoose';

if (existsSync('.env') && typeof process.loadEnvFile === 'function') process.loadEnvFile('.env');

const mongoUri = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017';
const databaseName = process.env.MONGODB_DATABASE ?? 'dehaat_core';
const dryRun = process.argv.includes('--dry-run');
const legacyPublicMediaUrl = /^https?:\/\/[^/]+(\/upload\/(?:product|business|category|brand|homepage)\/[^?#]+)([?#].*)?$/i;

const collections = [
  { name: 'products', fields: ['imageUrl', 'thumbnailUrl'], arrays: ['gallery'] },
  { name: 'categories', fields: ['imageUrl', 'thumbnailUrl'], arrays: [] },
  { name: 'brands', fields: ['imageUrl', 'thumbnailUrl'], arrays: [] },
  { name: 'media_files', fields: ['publicUrl'], arrays: [] },
];

function toRelativeMediaPath(value) {
  if (typeof value !== 'string') return value;
  const match = value.trim().match(legacyPublicMediaUrl);
  return match ? match[1] + (match[2] ?? '') : value;
}

async function main() {
  await mongoose.connect(mongoUri, { dbName: databaseName });
  const db = mongoose.connection.db;
  if (!db) throw new Error('MongoDB connection did not expose a database.');

  let changed = 0;
  for (const definition of collections) {
    const exists = await db.listCollections({ name: definition.name }, { nameOnly: true }).hasNext();
    if (!exists) continue;
    const collection = db.collection(definition.name);
    let operations = [];

    const flush = async () => {
      if (!operations.length) return;
      if (!dryRun) await collection.bulkWrite(operations, { ordered: false });
      changed += operations.length;
      operations = [];
    };

    for await (const document of collection.find({})) {
      const set = {};
      for (const field of definition.fields) {
        const normalized = toRelativeMediaPath(document[field]);
        if (normalized !== document[field]) set[field] = normalized;
      }
      for (const field of definition.arrays) {
        if (!Array.isArray(document[field])) continue;
        const normalized = document[field].map(toRelativeMediaPath);
        if (normalized.some((value, index) => value !== document[field][index])) set[field] = normalized;
      }
      if (Object.keys(set).length) {
        operations.push({ updateOne: { filter: { _id: document._id }, update: { $set: set } } });
        if (operations.length >= 500) await flush();
      }
    }
    await flush();
  }

  process.stdout.write(
    'Relative media path backfill ' + (dryRun ? 'dry-run' : 'completed') +
    ': ' + changed + ' document(s) ' + (dryRun ? 'would be updated' : 'updated') + '.\n',
  );
}

main()
  .catch((error) => {
    process.stderr.write((error instanceof Error ? error.stack : String(error)) + '\n');
    process.exitCode = 1;
  })
  .finally(async () => { await mongoose.disconnect(); });
