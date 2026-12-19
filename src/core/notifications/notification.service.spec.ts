import { NotFoundException } from '@nestjs/common';
import { classifyOrderEvent, sellerAudience } from './notification-projector.service';
import { NotificationService } from './notification.service';

const org = '507f1f77bcf86cd799439011';
const reader = '507f1f77bcf86cd799439012';
const event = { key: 'order.created:source', audience: 'org:' + org, kind: 'order.created', target: 'orders', reference: 'D0512090003', occurredAt: new Date('2026-12-18') };
const exec = (result: unknown) => ({ exec: jest.fn().mockResolvedValue(result) });

describe('notification targeting', () => {
  it('scopes seller notices by organization rather than buyer or unrelated tenant', () => {
    expect(sellerAudience({ sellerOrganizationId: org, sellerTenantId: reader })).toBe('org:' + org);
    expect(sellerAudience({ sellerTenantId: org })).toBe('org:' + org);
    expect(sellerAudience({ sellerOrganizationId: 'invalid' })).toBeNull();
    expect(sellerAudience({})).toBeNull();
  });
  it('classifies actionable order exceptions without treating unrelated transitions as exceptions', () => {
    expect(classifyOrderEvent('order', 'cancelled')).toBe('order.cancelled');
    expect(classifyOrderEvent('refund', 'requested')).toBe('refund.requested');
    expect(classifyOrderEvent('shipment', 'failed')).toBe('shipment.failed');
    expect(classifyOrderEvent('order', 'delivered')).toBeUndefined();
    expect(classifyOrderEvent('fulfillment', 'ready')).toBe('order.ready');
    expect(classifyOrderEvent('order', 'accepted')).toBeUndefined();
    expect(classifyOrderEvent('payment', 'cancelled')).toBeUndefined();
  });
});

describe('NotificationService', () => {
  it('publishes idempotently and never resets the read state on retry', async () => {
    const notifications = { updateOne: jest.fn().mockReturnValue(exec({})) };
    const service = new NotificationService(notifications as any, {} as any);
    await service.publish(event);
    await service.publish(event);
    expect(notifications.updateOne).toHaveBeenCalledTimes(2);
    const args = notifications.updateOne.mock.calls[0];
    expect(args[0]).toEqual({ _id: event.key + ':' + event.audience });
    expect(args[1]).toEqual({ $setOnInsert: expect.objectContaining({ audience: event.audience, readBy: [] }) });
    expect(args[2]).toEqual(expect.objectContaining({ upsert: true }));
  });

  it('scopes both reading and mark-all to the authenticated audience and reader', async () => {
    const notifications = {
      updateOne: jest.fn().mockReturnValue(exec({ matchedCount: 0 })),
      updateMany: jest.fn().mockReturnValue(exec({})),
    };
    const service = new NotificationService(notifications as any, {} as any);
    await expect(service.markRead(event.audience, reader, 'foreign-id')).rejects.toBeInstanceOf(NotFoundException);
    expect(notifications.updateOne).toHaveBeenCalledWith({ _id: 'foreign-id', audience: event.audience }, { $addToSet: { readBy: reader } });
    await service.markRead([event.audience], reader, 'foreign-id').catch(() => undefined);
    expect(notifications.updateOne).toHaveBeenLastCalledWith({ _id: 'foreign-id', audience: { $in: [event.audience] } }, { $addToSet: { readBy: reader } });
    await service.markAllRead(event.audience, reader);
    expect(notifications.updateMany).toHaveBeenCalledWith({ audience: event.audience, readBy: { $ne: reader } }, { $addToSet: { readBy: reader } });
  });

  it('lists only the requested audience, reports unread count and hides reader IDs', async () => {
    const row = { _id: 'event-1', ...event, readBy: ['other-reader'] };
    const query = { sort: jest.fn().mockReturnThis(), skip: jest.fn().mockReturnThis(), limit: jest.fn().mockReturnThis(), lean: jest.fn().mockReturnThis(), exec: jest.fn().mockResolvedValue([row]) };
    const notifications = { find: jest.fn().mockReturnValue(query), countDocuments: jest.fn().mockReturnValue(exec(1)) };
    const service = new NotificationService(notifications as any, {} as any);
    const result = await service.list(event.audience, reader, '2', true);
    expect(notifications.find).toHaveBeenCalledWith({ audience: event.audience, readBy: { $ne: reader } });
    expect(query.skip).toHaveBeenCalledWith(20);
    expect(result).toMatchObject({ page: 2, unreadCount: 1, total: 1, items: [{ id: 'event-1', read: false }] });
    expect(result.items[0]).not.toHaveProperty('readBy');
  });

  it('stores opt-in preferences per actor and organization, all off by default', async () => {
    const preferences = { findById: jest.fn().mockReturnValue({ lean: () => exec(null) }), updateOne: jest.fn().mockReturnValue(exec({})) };
    const service = new NotificationService({} as any, preferences as any);
    expect(await service.getPreferences(event.audience, reader)).toEqual({ sms: false, push: false, social: false });
    const input = { sms: true, push: false, social: true };
    expect(await service.setPreferences(event.audience, reader, input)).toEqual(input);
    expect(preferences.updateOne).toHaveBeenCalledWith({ _id: event.audience + ':' + reader }, { $set: input }, { upsert: true });
  });
});

describe('durable notification projection', () => {
  it('marks the canonical source only after its notification has been published', async () => {
    const { NotificationProjector } = await import('./notification-projector.service');
    const row = { _id: 'source', readyAt: new Date() };
    const model = {
      modelName: 'OrderRecord',
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnThis(), limit: jest.fn().mockReturnThis(),
        lean: jest.fn().mockReturnThis(), exec: jest.fn().mockResolvedValue([row]),
      }),
      updateOne: jest.fn().mockReturnValue(exec({})),
    };
    const projector = new NotificationProjector({} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    const logger = jest.spyOn((projector as any).logger, 'warn').mockImplementation(() => undefined);
    const handler = jest.fn().mockRejectedValueOnce(new Error('temporary write error')).mockResolvedValueOnce(undefined);
    await (projector as any).project(model, { creationStatus: 'ready' }, 'readyAt', handler);
    expect(model.updateOne).not.toHaveBeenCalled();
    await (projector as any).project(model, { creationStatus: 'ready' }, 'readyAt', handler);
    expect(model.updateOne).toHaveBeenCalledWith({ _id: row._id, readyAt: row.readyAt }, { $set: { notificationProjectedAt: row.readyAt } }, { timestamps: false });
    logger.mockRestore();
  });
});
