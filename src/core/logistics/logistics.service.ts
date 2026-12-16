import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { compare, hash } from 'bcryptjs';
import { randomInt } from 'node:crypto';
import { OrderService } from '../orders/order.service';
import {
  OrderFulfillmentStatus,
  OrderMetaScope,
  OrderShipmentStatus,
  OrderSourceSystem,
  OrderStatus,
} from '../orders/domain/order.enums';
import { LogisticsDriverRecord, LogisticsRequestRecord, LogisticsTripRecord, LogisticsVehicleRecord } from './infrastructure/persistence/logistics.schema';
import { LogisticsAllocationBasis, LogisticsDriverStatus, LogisticsRequestStatus, LogisticsTripStatus } from './domain/logistics.enums';
import { AggregateTripDto, ReadyOrderDto } from './presentation/http/dto/logistics.dto';
import { ServiceInventoryClient } from './service-inventory.client';

@Injectable()
export class LogisticsService {
  private readonly logger = new Logger(LogisticsService.name);

  constructor(
    @InjectModel(LogisticsDriverRecord.name) private readonly drivers: Model<LogisticsDriverRecord>,
    @InjectModel(LogisticsVehicleRecord.name) private readonly vehicles: Model<LogisticsVehicleRecord>,
    @InjectModel(LogisticsRequestRecord.name) private readonly requests: Model<LogisticsRequestRecord>,
    @InjectModel(LogisticsTripRecord.name) private readonly trips: Model<LogisticsTripRecord>,
    private readonly orders: OrderService,
    private readonly serviceInventory: ServiceInventoryClient,
  ) {}

  async readyOrder(dto: ReadyOrderDto) {
    const existing = await this.requests.findOne({ orderId: dto.orderId }).select('-deliveryCodeHash').lean().exec();
    if (existing) return { request: existing, deliveryCode: null, duplicate: true };
    if (!dto.freightPaid) throw new BadRequestException('Transport fare must be collected before dispatch.');
    const code = String(randomInt(100000, 1000000));
    const deliveryCodeHash = await hash(code, 10);
    try {
      const request = await this.requests.create({
        ...dto,
        deliveryCodeHash,
        organizationId: dto.organizationId ? new Types.ObjectId(dto.organizationId) : null,
        status: LogisticsRequestStatus.READY,
      });
      const safe = request.toObject();
      delete (safe as any).deliveryCodeHash;
      return { request: safe, deliveryCode: code, duplicate: false };
    } catch (error: any) {
      if (error?.code === 11000) {
        const request = await this.requests.findOne({ orderId: dto.orderId }).select('-deliveryCodeHash').lean().exec();
        return { request, deliveryCode: null, duplicate: true };
      }
      throw error;
    }
  }

  private async applyOrderMetaEvent(
    orderCode: string,
    scope: OrderMetaScope,
    toStatus: string,
    eventType: string,
    idempotencyKey: string,
    reason: string,
  ) {
    const detail = await this.orders.getOrderDetail(orderCode) as any;
    if (!detail?.meta) throw new NotFoundException('Canonical order status was not initialized.');
    const field = scope === OrderMetaScope.SHIPMENT ? 'shipmentStatus'
      : scope === OrderMetaScope.ORDER ? 'orderStatus'
        : scope === OrderMetaScope.FULFILLMENT ? 'fulfillmentStatus' : '';
    if (!field) throw new BadRequestException('Unsupported logistics order metadata scope.');
    if (detail.meta[field] === toStatus) return detail;
    await this.orders.applyMetaEvent(orderCode, {
      scope,
      eventType,
      toStatus,
      idempotencyKey,
      sourceSystem: OrderSourceSystem.LOGISTICS,
      reason,
    }, { actorType: 'service' });
    return this.orders.getOrderDetail(orderCode) as any;
  }

  private async syncShipmentAssigned(orderCode: string, tripId: string) {
    let detail = await this.orders.getOrderDetail(orderCode) as any;
    let status = detail.meta?.shipmentStatus;
    if (status === OrderShipmentStatus.NOT_READY || status === OrderShipmentStatus.FAILED) {
      detail = await this.applyOrderMetaEvent(
        orderCode, OrderMetaScope.SHIPMENT, OrderShipmentStatus.READY,
        'logistics_shipment_ready', 'logistics:' + orderCode + ':trip:' + tripId + ':ready',
        'سفارش برای تخصیص حمل آماده است.',
      );
      status = detail.meta?.shipmentStatus;
    }
    if (status === OrderShipmentStatus.READY) {
      detail = await this.applyOrderMetaEvent(
        orderCode, OrderMetaScope.SHIPMENT, OrderShipmentStatus.ASSIGNED,
        'logistics_shipment_assigned', 'logistics:' + orderCode + ':trip:' + tripId + ':assigned',
        'سفارش به سفر حمل تخصیص داده شد.',
      );
    }
    return detail;
  }

  private async syncShipmentReadyAfterCancellation(orderCode: string, tripId: string) {
    const detail = await this.orders.getOrderDetail(orderCode) as any;
    if (detail.meta?.shipmentStatus !== OrderShipmentStatus.ASSIGNED) return detail;
    return this.applyOrderMetaEvent(
      orderCode, OrderMetaScope.SHIPMENT, OrderShipmentStatus.READY,
      'logistics_assignment_released', 'logistics:' + orderCode + ':trip:' + tripId + ':released',
      'تخصیص سفر لغو شد؛ سفارش دوباره آماده تخصیص حمل است.',
    );
  }

  private async syncShipmentInTransit(orderCode: string, tripId: string) {
    let detail = await this.syncShipmentAssigned(orderCode, tripId);
    let status = detail.meta?.shipmentStatus;
    if (status === OrderShipmentStatus.ASSIGNED) {
      detail = await this.applyOrderMetaEvent(
        orderCode, OrderMetaScope.SHIPMENT, OrderShipmentStatus.PICKED_UP,
        'logistics_shipment_picked_up', 'logistics:' + orderCode + ':trip:' + tripId + ':picked-up',
        'کالا به راننده تحویل داده شد.',
      );
      status = detail.meta?.shipmentStatus;
    }
    if (status === OrderShipmentStatus.PICKED_UP) {
      detail = await this.applyOrderMetaEvent(
        orderCode, OrderMetaScope.SHIPMENT, OrderShipmentStatus.IN_TRANSIT,
        'logistics_shipment_in_transit', 'logistics:' + orderCode + ':trip:' + tripId + ':in-transit',
        'سفارش حرکت کرده و در مسیر تحویل است.',
      );
      status = detail.meta?.shipmentStatus;
    }
    if (![OrderShipmentStatus.IN_TRANSIT, OrderShipmentStatus.PARTIALLY_DELIVERED, OrderShipmentStatus.DELIVERED].includes(status)) {
      throw new ConflictException('Shipment state is not ready to enter transit.');
    }
    if (detail.meta?.orderStatus === OrderStatus.READY_FOR_DISPATCH) {
      detail = await this.applyOrderMetaEvent(
        orderCode, OrderMetaScope.ORDER, OrderStatus.IN_FULFILLMENT,
        'logistics_order_in_fulfillment', 'logistics:' + orderCode + ':trip:' + tripId + ':order-in-fulfillment',
        'سفارش تحویل حمل‌ونقل شد.',
      );
    }
    return detail;
  }

  private async syncOrderDelivered(orderCode: string, tripId: string) {
    let detail = await this.orders.getOrderDetail(orderCode) as any;
    let shipmentStatus = detail.meta?.shipmentStatus;
    if (shipmentStatus === OrderShipmentStatus.PICKED_UP) {
      detail = await this.applyOrderMetaEvent(
        orderCode, OrderMetaScope.SHIPMENT, OrderShipmentStatus.IN_TRANSIT,
        'logistics_shipment_in_transit', 'logistics:' + orderCode + ':trip:' + tripId + ':in-transit',
        'سفارش در مسیر تحویل است.',
      );
      shipmentStatus = detail.meta?.shipmentStatus;
    }
    if ([OrderShipmentStatus.IN_TRANSIT, OrderShipmentStatus.PARTIALLY_DELIVERED].includes(shipmentStatus)) {
      detail = await this.applyOrderMetaEvent(
        orderCode, OrderMetaScope.SHIPMENT, OrderShipmentStatus.DELIVERED,
        'logistics_shipment_delivered', 'logistics:' + orderCode + ':trip:' + tripId + ':delivered',
        'تحویل سفارش با کد تأیید مشتری ثبت شد.',
      );
    }
    if ([OrderFulfillmentStatus.READY, OrderFulfillmentStatus.PARTIALLY_FULFILLED].includes(detail.meta?.fulfillmentStatus)) {
      detail = await this.applyOrderMetaEvent(
        orderCode, OrderMetaScope.FULFILLMENT, OrderFulfillmentStatus.FULFILLED,
        'logistics_fulfillment_completed', 'logistics:' + orderCode + ':trip:' + tripId + ':fulfillment-completed',
        'تمام اقلام سفارش تحویل شده‌اند.',
      );
    }
    if ([OrderStatus.IN_FULFILLMENT, OrderStatus.PARTIALLY_DELIVERED].includes(detail.meta?.orderStatus)) {
      detail = await this.applyOrderMetaEvent(
        orderCode, OrderMetaScope.ORDER, OrderStatus.DELIVERED,
        'logistics_order_delivered', 'logistics:' + orderCode + ':trip:' + tripId + ':order-delivered',
        'تحویل نهایی سفارش تأیید شد.',
      );
    }
    return detail;
  }

  async aggregate(dto: AggregateTripDto, actorId: string) {
    const ids = [...new Set(dto.requestIds)];
    if (ids.length !== dto.requestIds.length) throw new BadRequestException('Duplicate request IDs are not allowed.');
    const [driver, vehicle, requests] = await Promise.all([
      this.drivers.findById(dto.driverId).exec(),
      this.vehicles.findById(dto.vehicleId).exec(),
      this.requests.find({
        _id: { $in: ids },
        status: LogisticsRequestStatus.READY,
        freightPaid: true,
        tripId: null,
      }).exec(),
    ]);
    if (!driver || driver.status !== LogisticsDriverStatus.ACTIVE || driver.licenseExpiresAt <= new Date()) {
      throw new BadRequestException('Driver is unavailable or has an expired license.');
    }
    if (!vehicle || !vehicle.isActive) throw new BadRequestException('Vehicle is unavailable.');
    if (requests.length !== ids.length) throw new ConflictException('One or more shipment requests are no longer ready for dispatch.');
    if (!driver.qualifiedVehicleClasses.includes(vehicle.vehicleClass)) {
      throw new BadRequestException('Driver is not qualified for the selected vehicle class.');
    }
    const weight = requests.reduce((sum, item) => sum + item.weightKg, 0);
    const volume = requests.reduce((sum, item) => sum + item.volumeM3, 0);
    if (weight > vehicle.capacityKg || volume > vehicle.capacityM3) {
      throw new BadRequestException('Consolidated shipment exceeds vehicle capacity.');
    }
    for (const request of requests) {
      if (!vehicle.supportedShipmentClasses.includes(request.shipmentClass)) {
        throw new BadRequestException('Vehicle is incompatible with shipment ' + request.orderCode + '.');
      }
      if (request.requiresRefrigeration && !vehicle.refrigerated) {
        throw new BadRequestException('A refrigerated vehicle is required.');
      }
    }

    const totalFare = requests.reduce((sum, item) => sum + item.customerFreightKarsas, 0);
    if (!Number.isSafeInteger(dto.carrierCostKarsas) || dto.carrierCostKarsas < 0 || dto.carrierCostKarsas > totalFare) {
      throw new BadRequestException('Carrier cost must be an integer not exceeding the collected customer fares.');
    }
    const allocationBasis = dto.allocationBasis ?? LogisticsAllocationBasis.CUSTOMER_FARE;
    const basisOf = (request: LogisticsRequestRecord) =>
      allocationBasis === LogisticsAllocationBasis.WEIGHT ? request.weightKg
        : allocationBasis === LogisticsAllocationBasis.VOLUME ? request.volumeM3 : request.customerFreightKarsas;
    const totalBasis = requests.reduce((sum, item) => sum + basisOf(item), 0);
    let allocated = 0;
    const allocations = requests.map((request, index) => {
      const cost = index === requests.length - 1
        ? dto.carrierCostKarsas - allocated
        : Math.floor(dto.carrierCostKarsas * basisOf(request) / totalBasis);
      allocated += cost;
      return {
        requestId: request._id,
        customerFareKarsas: request.customerFreightKarsas,
        allocatedCarrierCostKarsas: cost,
      };
    });

    const tripId = new Types.ObjectId();
    const reserve = await this.requests.updateMany(
      { _id: { $in: ids }, status: LogisticsRequestStatus.READY, tripId: null },
      { $set: { status: LogisticsRequestStatus.ASSIGNED, tripId } },
    ).exec();
    if (reserve.modifiedCount !== ids.length) {
      await this.requests.updateMany({ _id: { $in: ids }, tripId }, { $set: { status: LogisticsRequestStatus.READY, tripId: null } }).exec();
      throw new ConflictException('Shipment reservation conflict; retry dispatch.');
    }
    try {
      const trip = await this.trips.create({
        _id: tripId,
        driverId: driver._id,
        vehicleId: vehicle._id,
        requestIds: requests.map(item => item._id),
        allocations,
        totalCustomerFareKarsas: totalFare,
        carrierCostKarsas: dto.carrierCostKarsas,
        platformMarginKarsas: totalFare - dto.carrierCostKarsas,
        allocationBasis,
        status: LogisticsTripStatus.PLANNED,
        createdBy: new Types.ObjectId(actorId),
      });
      for (const request of requests) {
        try {
          await this.syncShipmentAssigned(request.orderCode, String(tripId));
        } catch (error: any) {
          this.logger.warn('Order shipment assignment projection failed for ' + request.orderCode + ': ' + (error?.message ?? 'unknown error'));
        }
      }
      return trip;
    } catch (error) {
      await this.requests.updateMany({ _id: { $in: ids }, tripId }, { $set: { status: LogisticsRequestStatus.READY, tripId: null } }).exec();
      throw error;
    }
  }

  async transitionTrip(id: string, status: LogisticsTripStatus) {
    const trip = await this.trips.findById(id).exec();
    if (!trip) throw new NotFoundException('Trip not found.');
    const allowed: Record<string, string[]> = {
      planned: ['accepted', 'cancelled'],
      accepted: ['loading', 'cancelled'],
      loading: ['in_transit', 'cancelled'],
      in_transit: [],
      delivered: [],
      cancelled: [],
    };
    if (!allowed[trip.status]?.includes(status)) throw new ConflictException('Invalid trip state transition.');

    if (status === LogisticsTripStatus.CANCELLED) {
      const requests = await this.requests.find({
        _id: { $in: trip.requestIds },
        status: LogisticsRequestStatus.ASSIGNED,
      }).exec();
      for (const request of requests) {
        try {
          await this.syncShipmentReadyAfterCancellation(request.orderCode, String(trip._id));
        } catch (error: any) {
          this.logger.warn('Order shipment release projection failed for ' + request.orderCode + ': ' + (error?.message ?? 'unknown error'));
        }
      }
      await this.requests.updateMany(
        { _id: { $in: requests.map(item => item._id) }, status: LogisticsRequestStatus.ASSIGNED },
        { $set: { status: LogisticsRequestStatus.READY, tripId: null } },
      ).exec();
      trip.cancelledAt = new Date();
    }
    if (status === LogisticsTripStatus.ACCEPTED) trip.acceptedAt = new Date();
    if (status === LogisticsTripStatus.IN_TRANSIT) {
      const requests = await this.requests.find({
        _id: { $in: trip.requestIds },
        status: { $in: [LogisticsRequestStatus.ASSIGNED, LogisticsRequestStatus.IN_TRANSIT] },
      }).exec();
      for (const request of requests) {
        const detail = await this.syncShipmentInTransit(request.orderCode, String(trip._id));
        const organizationId = detail?.order?.sellerOrganizationId ? String(detail.order.sellerOrganizationId) : '';
        if (organizationId) {
          await this.serviceInventory.notifyShipmentHandover(request.orderCode, organizationId);
        }
      }
      await this.requests.updateMany(
        { _id: { $in: requests.map(item => item._id) }, status: LogisticsRequestStatus.ASSIGNED },
        { $set: { status: LogisticsRequestStatus.IN_TRANSIT } },
      ).exec();
      trip.departedAt = new Date();
    }
    trip.status = status;
    await trip.save();
    return trip;
  }

  async confirmDelivery(tripId: string, orderId: string, code: string) {
    const request = await this.requests.findOne({ orderId, tripId }).select('+deliveryCodeHash').exec();
    if (!request) throw new NotFoundException('Shipment is not part of this trip.');
    if (request.status === LogisticsRequestStatus.DELIVERED) {
      await this.syncOrderDelivered(request.orderCode, String(tripId));
      return { success: true, alreadyDelivered: true };
    }
    if (request.status !== LogisticsRequestStatus.IN_TRANSIT) {
      throw new ConflictException('Shipment is not in transit.');
    }
    if (!await compare(code, request.deliveryCodeHash)) throw new BadRequestException('Delivery confirmation code is invalid.');
    request.status = LogisticsRequestStatus.DELIVERED;
    request.deliveredAt = new Date();
    await request.save();
    await this.syncOrderDelivered(request.orderCode, String(tripId));
    const remaining = await this.requests.countDocuments({ tripId, status: { $ne: LogisticsRequestStatus.DELIVERED } });
    if (remaining === 0) {
      await this.trips.findByIdAndUpdate(tripId, {
        $set: { status: LogisticsTripStatus.DELIVERED, deliveredAt: new Date() },
      }).exec();
    }
    return { success: true, orderId, tripCompleted: remaining === 0 };
  }
}
