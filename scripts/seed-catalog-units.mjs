import { existsSync } from 'node:fs';
import mongoose from 'mongoose';

if (existsSync('.env') && typeof process.loadEnvFile === 'function') process.loadEnvFile('.env');

const mongoUri = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017';
const databaseName = process.env.MONGODB_DATABASE ?? 'dehaat_core';

const units = [
  { code: 'kg', symbol: 'kg', nameFa: 'کیلوگرم', nameEn: 'Kilogram', dimension: 'mass', baseUnitCode: 'kg', factorToBase: 1, isBase: true, decimalPlaces: 3 },
  { code: 'basket', symbol: 'سبد', nameFa: 'سبد', nameEn: 'Basket', dimension: 'package', baseUnitCode: 'basket', factorToBase: 1, isBase: true, decimalPlaces: 0 },
  { code: 'box', symbol: 'جعبه', nameFa: 'جعبه', nameEn: 'Box', dimension: 'package', baseUnitCode: 'box', factorToBase: 1, isBase: true, decimalPlaces: 0 },
  { code: 'carton', symbol: 'کارتن', nameFa: 'کارتن', nameEn: 'Carton', dimension: 'package', baseUnitCode: 'carton', factorToBase: 1, isBase: true, decimalPlaces: 0 },
  { code: 'g', symbol: 'g', nameFa: 'گرم', nameEn: 'Gram', dimension: 'mass', baseUnitCode: 'kg', factorToBase: 0.001, isBase: false, decimalPlaces: 0 },
  { code: 'mg', symbol: 'mg', nameFa: 'میلی‌گرم', nameEn: 'Milligram', dimension: 'mass', baseUnitCode: 'kg', factorToBase: 0.000001, isBase: false, decimalPlaces: 0 },
  { code: 'ton', symbol: 't', nameFa: 'تن', nameEn: 'Metric tonne', dimension: 'mass', baseUnitCode: 'kg', factorToBase: 1000, isBase: false, decimalPlaces: 3 },
  { code: 'l', symbol: 'L', nameFa: 'لیتر', nameEn: 'Litre', dimension: 'volume', baseUnitCode: 'l', factorToBase: 1, isBase: true, decimalPlaces: 3 },
  { code: 'ml', symbol: 'mL', nameFa: 'میلی‌لیتر', nameEn: 'Millilitre', dimension: 'volume', baseUnitCode: 'l', factorToBase: 0.001, isBase: false, decimalPlaces: 0 },
  { code: 'm3', symbol: 'm³', nameFa: 'متر مکعب', nameEn: 'Cubic metre', dimension: 'volume', baseUnitCode: 'l', factorToBase: 1000, isBase: false, decimalPlaces: 3 },
  { code: 'm', symbol: 'm', nameFa: 'متر', nameEn: 'Metre', dimension: 'length', baseUnitCode: 'm', factorToBase: 1, isBase: true, decimalPlaces: 3 },
  { code: 'cm', symbol: 'cm', nameFa: 'سانتی‌متر', nameEn: 'Centimetre', dimension: 'length', baseUnitCode: 'm', factorToBase: 0.01, isBase: false, decimalPlaces: 1 },
  { code: 'mm', symbol: 'mm', nameFa: 'میلی‌متر', nameEn: 'Millimetre', dimension: 'length', baseUnitCode: 'm', factorToBase: 0.001, isBase: false, decimalPlaces: 0 },
  { code: 'm2', symbol: 'm²', nameFa: 'متر مربع', nameEn: 'Square metre', dimension: 'area', baseUnitCode: 'm2', factorToBase: 1, isBase: true, decimalPlaces: 2 },
  { code: 'ha', symbol: 'ha', nameFa: 'هکتار', nameEn: 'Hectare', dimension: 'area', baseUnitCode: 'm2', factorToBase: 10000, isBase: false, decimalPlaces: 3 },
  { code: 'piece', symbol: 'عدد', nameFa: 'عدد', nameEn: 'Piece', dimension: 'count', baseUnitCode: 'piece', factorToBase: 1, isBase: true, decimalPlaces: 0 },
  { code: 'dozen', symbol: 'دوجین', nameFa: 'دوجین', nameEn: 'Dozen', dimension: 'count', baseUnitCode: 'piece', factorToBase: 12, isBase: false, decimalPlaces: 0 },
  { code: 'day', symbol: 'روز', nameFa: 'روز', nameEn: 'Day', dimension: 'time', baseUnitCode: 'day', factorToBase: 1, isBase: true, decimalPlaces: 0 },
  { code: 'hour', symbol: 'ساعت', nameFa: 'ساعت', nameEn: 'Hour', dimension: 'time', baseUnitCode: 'day', factorToBase: 1 / 24, isBase: false, decimalPlaces: 2 },
  { code: 'minute', symbol: 'دقیقه', nameFa: 'دقیقه', nameEn: 'Minute', dimension: 'time', baseUnitCode: 'day', factorToBase: 1 / 1440, isBase: false, decimalPlaces: 0 },
];

async function main() {
  await mongoose.connect(mongoUri, { dbName: databaseName });
  const db = mongoose.connection.db;
  if (!db) throw new Error('MongoDB connection did not expose a database.');
  const collection = db.collection('units');
  await collection.createIndex({ code: 1 }, { unique: true, name: 'uniq_unit_code' });
  await collection.createIndex({ dimension: 1, isActive: 1 }, { name: 'unit_dimension_active' });
  const result = await collection.bulkWrite(units.map((unit) => ({
    updateOne: {
      filter: { code: unit.code },
      update: { $setOnInsert: { ...unit, isActive: true, createdAt: new Date(), updatedAt: new Date() } },
      upsert: true,
    },
  })), { ordered: false });
  process.stdout.write('Catalog measurement units ready: ' + units.length + ' definitions; inserted=' + result.upsertedCount + ', existing=' + result.matchedCount + '.\n');
}

main()
  .catch((error) => {
    process.stderr.write((error instanceof Error ? error.stack : String(error)) + '\n');
    process.exitCode = 1;
  })
  .finally(async () => { await mongoose.disconnect(); });
