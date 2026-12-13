import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import mongoose from 'mongoose';

if (existsSync('.env') && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile('.env');
}

const mongoUri = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017';
const databaseName = process.env.MONGODB_DATABASE ?? 'dehaat_core';
const dataDirectory = new URL('../src/core/geography/data/', import.meta.url);

function uniqueByCode(rows) {
  return [...new Map(rows.map((row) => [String(row.code), row])).values()]
    .map((row) => Object.fromEntries(Object.entries(row).filter(([, value]) => value !== undefined)));
}

async function upsertInChunks(collection, rows, chunkSize = 500) {
  let processed = 0;
  for (let offset = 0; offset < rows.length; offset += chunkSize) {
    const chunk = rows.slice(offset, offset + chunkSize);
    const result = await collection.bulkWrite(
      chunk.map((row) => ({
        updateOne: {
          filter: { code: row.code },
          update: { $setOnInsert: row },
          upsert: true,
        },
      })),
      { ordered: false },
    );
    processed += result.upsertedCount + result.matchedCount;
  }
  return processed;
}

async function fillMissingCoordinates(collection, rows, chunkSize = 500) {
  const withCoordinates = rows.filter((row) =>
    Number.isFinite(row.latitude) && Number.isFinite(row.longitude),
  );
  let modified = 0;
  for (let offset = 0; offset < withCoordinates.length; offset += chunkSize) {
    const chunk = withCoordinates.slice(offset, offset + chunkSize);
    const result = await collection.bulkWrite(
      chunk.map((row) => ({
        updateOne: {
          filter: {
            code: row.code,
            $or: [
              { latitude: { $exists: false } }, { latitude: null },
              { longitude: { $exists: false } }, { longitude: null },
            ],
          },
          update: { $set: { latitude: row.latitude, longitude: row.longitude } },
        },
      })),
      { ordered: false },
    );
    modified += result.modifiedCount;
  }
  return modified;
}

async function main() {
  const provincesRaw = JSON.parse(await readFile(new URL('provinces.json', dataDirectory), 'utf8'));
  const citiesRaw = JSON.parse(await readFile(new URL('cities.json', dataDirectory), 'utf8'));
  const provinces = uniqueByCode(provincesRaw).map((row) => ({ ...row, isActive: true }));
  const cities = uniqueByCode(citiesRaw).map((row) => ({ ...row, isActive: true }));
  const provinceCodes = new Set(provinces.map((province) => String(province.code)));
  const invalidCities = cities.filter((city) => !provinceCodes.has(String(city.provinceCode)));
  if (invalidCities.length) {
    throw new Error('Geography seed contains cities with unknown province codes.');
  }

  await mongoose.connect(mongoUri, { dbName: databaseName });
  const database = mongoose.connection.db;
  if (!database) throw new Error('MongoDB connection did not expose a database.');

  const provinceCollection = database.collection('provinces');
  const cityCollection = database.collection('cities');
  await Promise.all([
    provinceCollection.createIndex({ code: 1 }, { unique: true, name: 'uniq_province_code' }),
    cityCollection.createIndex({ code: 1 }, { unique: true, name: 'uniq_city_code' }),
    cityCollection.createIndex({ provinceCode: 1, name: 1, code: 1 }, { name: 'city_province_name' }),
  ]);

  const [provinceCount, cityCount] = await Promise.all([
    upsertInChunks(provinceCollection, provinces),
    upsertInChunks(cityCollection, cities),
  ]);
  const [provinceCoordinatesUpdated, cityCoordinatesUpdated] = await Promise.all([
    fillMissingCoordinates(provinceCollection, provinces),
    fillMissingCoordinates(cityCollection, cities),
  ]);

  process.stdout.write(
    'Geography reference data is ready: ' +
    provinces.length + ' provinces, ' + cities.length + ' cities. ' +
    'Existing records were preserved; only missing codes were inserted.\n',
  );
  process.stdout.write('Matched/upserted: provinces=' + provinceCount + ', cities=' + cityCount + '\n');
  process.stdout.write('Missing map centers filled: provinces=' + provinceCoordinatesUpdated + ', cities=' + cityCoordinatesUpdated + '\n');
}

main()
  .catch((error) => {
    process.stderr.write((error instanceof Error ? error.stack : String(error)) + '\n');
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
