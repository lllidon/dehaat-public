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

  it('does not synthesize an empty or malformed location when an address has no coordinates', () => {
    const address = new Address(baseAddress);

    expect(address.get('location')).toBeUndefined();
    expect(address.validateSync()).toBeUndefined();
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
});
