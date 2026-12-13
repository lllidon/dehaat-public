import { Mongoose, Types } from 'mongoose';
import { AddressSchema } from './address.schema';

describe('AddressSchema GeoJSON location', () => {
  const mongoose = new Mongoose();
  const Address = mongoose.model('AddressGeoJsonSchemaTest', AddressSchema);
  const baseAddress = {
    customerId: new Types.ObjectId(),
    title: 'Home',
    type: 'home',
    fullAddress: 'Sari, Farahabad Boulevard',
  };

  it('requires a valid map-selected GeoJSON Point', () => {
    const address = new Address(baseAddress);

    expect(address.get('location')).toBeUndefined();
    expect(address.validateSync()?.errors.location).toBeDefined();
  });

  it('stores a supplied GeoJSON Point without adding a nested type wrapper', () => {
    const address = new Address({
      ...baseAddress,
      location: { type: 'Point', coordinates: [53.0588, 36.5633] },
    });

    expect(address.validateSync()).toBeUndefined();
    expect(address.toObject().location).toEqual({
      type: 'Point',
      coordinates: [53.0588, 36.5633],
    });
  });

  it('rejects empty and out-of-range coordinates', () => {
    const empty = new Address({ ...baseAddress, location: { type: 'Point', coordinates: [] } });
    const invalid = new Address({ ...baseAddress, location: { type: 'Point', coordinates: [200, 95] } });

    expect(empty.validateSync()?.errors['location.coordinates']).toBeDefined();
    expect(invalid.validateSync()?.errors['location.coordinates']).toBeDefined();
  });
});
