import { LogisticsService } from './logistics.service';
import { LogisticsTripSchema } from './infrastructure/persistence/logistics.schema';
import { LogisticsTripStatus } from './domain/logistics.enums';

describe('allocation index compatibility', () => {
  it('uses unique boolean partial indexes for both driver and vehicle', () => {
    const indexes = LogisticsTripSchema.indexes();
    for (const field of ['driverId', 'vehicleId']) {
      const index = indexes.find(([keys, options]) => keys[field] === 1 && options.unique === true);
      expect(index?.[1].partialFilterExpression).toEqual({ isActive: true });
    }
  });

  it('backfills historical trips around index creation and shares the initialization', async () => {
    const sequence: string[] = [];
    const trips = {
      updateMany: jest.fn((_filter: any, update: any) => ({ exec: async () => { sequence.push(update.$set.isActive ? 'active' : 'terminal'); } })),
      createIndexes: jest.fn(async () => { sequence.push('indexes'); }),
    };
    const model = { createIndexes: jest.fn(async () => undefined) };
    const service = new LogisticsService(model as any, model as any, model as any, trips as any, {} as any, {} as any);
    await Promise.all([service.ensureAllocationIndexes(), service.ensureAllocationIndexes()]);
    expect(sequence).toEqual(['terminal', 'indexes', 'active']);
    expect(trips.updateMany).toHaveBeenNthCalledWith(1,
      { status: { $in: [LogisticsTripStatus.DELIVERED, LogisticsTripStatus.CANCELLED] }, isActive: { $ne: false } },
      { $set: { isActive: false } });
    expect(trips.updateMany).toHaveBeenNthCalledWith(2,
      { status: { $in: [LogisticsTripStatus.PLANNED, LogisticsTripStatus.ACCEPTED, LogisticsTripStatus.LOADING, LogisticsTripStatus.IN_TRANSIT] }, isActive: { $ne: true } },
      { $set: { isActive: true } });
  });

  it('blocks allocation and retries initialization if backfilling finds a duplicate', async () => {
    let fail = true;
    const trips = {
      updateMany: jest.fn((_filter: any, update: any) => ({ exec: async () => { if (update.$set.isActive && fail) throw new Error('duplicate'); } })),
      createIndexes: jest.fn(async () => undefined),
    };
    const model = { createIndexes: jest.fn(async () => undefined) };
    const service = new LogisticsService(model as any, model as any, model as any, trips as any, {} as any, {} as any);
    await expect(service.ensureAllocationIndexes()).rejects.toThrow('ایندکس‌های یکتای تخصیص حمل');
    fail = false;
    await expect(service.ensureAllocationIndexes()).resolves.toBeUndefined();
    expect(trips.createIndexes).toHaveBeenCalledTimes(2);
  });
});
