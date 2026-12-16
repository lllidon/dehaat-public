import {
  BadRequestException, Body, Controller, Delete, Get, Header,
  NotFoundException, Param, Patch, Post, Req, UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Model, Types } from 'mongoose';
import { ParseObjectIdPipe } from '../../../../platform/http/pipes/parse-object-id.pipe';
import { MemberIdentityService } from '../../../identity/application/member-identity.service';
import { AddressRecord } from '../../infrastructure/persistence/address.schema';
import { CustomerRecord } from '../../infrastructure/persistence/customer.schema';
import { CityRecord, ProvinceRecord } from '../../../geography/infrastructure/persistence/geography.schema';
import { CreateAddressDto, UpdateAddressDto } from './dto/address.dto';
import { UpdateOwnCustomerProfileDto } from './dto/customer-profile.dto';
import { OrderRecord, OrderMetaRecord } from '../../../orders/infrastructure/persistence/order.schema';
import { OrderBuyerType, OrderCreationStatus, OrderMetaRecordType } from '../../../orders/domain/order.enums';
import { WalletService } from '../../../wallet/wallet.service';
import { VisitorEventRecord } from '../../../visitor-tracking/infrastructure/persistence/visitor-tracking.schema';

const CUSTOMER_COOKIE = 'dehaat_customer_session';

function readCookie(request: Request, name: string): string | undefined {
  const raw = request.headers.cookie;
  if (!raw) return undefined;
  const item = raw.split(';').map(value => value.trim()).find(value => value.startsWith(name + '='));
  if (!item) return undefined;
  try { return decodeURIComponent(item.slice(name.length + 1)); } catch { return undefined; }
}

@ApiTags('Customer Profile and Address Book')
@Controller('customer')
export class CustomerProfileController {
  constructor(
    private readonly identity: MemberIdentityService,
    @InjectModel(CustomerRecord.name) private readonly customers: Model<CustomerRecord>,
    @InjectModel(AddressRecord.name) private readonly addresses: Model<AddressRecord>,
    @InjectModel(ProvinceRecord.name) private readonly provinces: Model<ProvinceRecord>,
    @InjectModel(CityRecord.name) private readonly cities: Model<CityRecord>,
    @InjectModel(OrderRecord.name) private readonly orders: Model<OrderRecord>,
    @InjectModel(OrderMetaRecord.name) private readonly orderMeta: Model<OrderMetaRecord>,
    @InjectModel(VisitorEventRecord.name) private readonly activities: Model<VisitorEventRecord>,
    private readonly wallets: WalletService,
  ) {}

  private async resolveCustomer(request: Request) {
    const token = readCookie(request, CUSTOMER_COOKIE);
    if (!token) throw new UnauthorizedException('برای مدیریت پروفایل ابتدا وارد حساب مشتری شوید.');
    const member = await this.identity.getBrowserSession(token);
    let customer = member.customerId
      ? await this.customers.findById(member.customerId).exec()
      : null;
    if (!customer && member.phone) {
      customer = await this.customers.findOne({ mobile: member.phone }).exec();
      if (customer) await this.identity.linkCustomerProfile(member.id, String(customer._id));
    }
    if (!customer || customer.status === 'archived') {
      throw new UnauthorizedException('پروفایل مشتری به حساب مرکزی متصل نیست یا فعال نیست.');
    }
    return { member, customer };
  }

  private serializeAddress(address: any) {
    if (!address) return address;
    const value = typeof address.toObject === 'function' ? address.toObject() : address;
    return { ...value, id: String(value._id), _id: String(value._id) };
  }

  @Get('profile')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Get the authenticated customer profile for self-service editing.' })
  async getProfile(@Req() request: Request) {
    const { customer } = await this.resolveCustomer(request);
    return {
      id: String(customer._id),
      firstName: customer.firstName,
      lastName: customer.lastName,
      mobile: customer.mobile,
      email: customer.email ?? null,
      status: customer.status,
      createdAt: customer.createdAt,
    };
  }

  @Patch('profile')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Update the authenticated customer personal details. Verified mobile is read-only.' })
  async updateProfile(@Req() request: Request, @Body() input: UpdateOwnCustomerProfileDto) {
    const { member, customer } = await this.resolveCustomer(request);
    const firstName = input.firstName?.trim() ?? customer.firstName;
    const lastName = input.lastName?.trim() ?? customer.lastName;
    const email = input.email === undefined ? (customer.email ?? null) : (input.email?.trim().toLowerCase() || null);
    const before = {
      firstName: customer.firstName,
      lastName: customer.lastName,
      email: customer.email ?? null,
    };
    customer.firstName = firstName;
    customer.lastName = lastName;
    customer.email = email;
    await customer.save();
    try {
      await this.identity.updateCustomerMemberProfile(member.id, {
        name: firstName + ' ' + lastName,
        email,
      });
    } catch (error) {
      customer.firstName = before.firstName;
      customer.lastName = before.lastName;
      customer.email = before.email;
      await customer.save();
      throw error;
    }
    return {
      id: String(customer._id),
      firstName: customer.firstName,
      lastName: customer.lastName,
      mobile: customer.mobile,
      email: customer.email ?? null,
      status: customer.status,
      createdAt: customer.createdAt,
    };
  }

  @Get('wallet')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Get wallet balances for the authenticated customer only.' })
  async getWallet(@Req() request: Request) {
    const { customer } = await this.resolveCustomer(request);
    await this.wallets.getOrCreateWallet('customer', String(customer._id), 'IRR', { actorType: 'system' });
    const [wallets, currencies] = await Promise.all([
      this.wallets.listWallets({ ownerType: 'customer', ownerId: String(customer._id), limit: 50 }),
      this.wallets.listCurrencies(),
    ]);
    const currencyByCode = new Map(currencies.map(currency => [currency.code, currency]));
    return {
      items: wallets.map((wallet: any) => {
        const currency: any = currencyByCode.get(wallet.currencyCode);
        return {
          id: String(wallet._id),
          currencyCode: wallet.currencyCode,
          status: wallet.status,
          availableMinor: wallet.availableMinor,
          reservedMinor: wallet.reservedMinor,
          creditLimitMinor: wallet.creditLimitMinor,
          totalMinor: wallet.totalMinor,
          creditAvailableMinor: wallet.creditAvailableMinor,
          currency: currency ? {
            name: currency.name,
            symbol: currency.symbol,
            decimals: currency.decimals,
            isBase: currency.isBase,
          } : null,
        };
      }),
    };
  }

  @Get('orders')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List orders belonging to the authenticated customer.' })
  async listCustomerOrders(@Req() request: Request) {
    const { customer } = await this.resolveCustomer(request);
    const orders = await this.orders.find({
      buyerId: customer._id,
      buyerType: OrderBuyerType.CUSTOMER,
      creationStatus: OrderCreationStatus.READY,
    }).sort({ placedAt: -1, _id: -1 }).limit(50).lean().exec();
    const orderCodes = orders.map(order => order.orderCode);
    const [states, currencies] = await Promise.all([
      orderCodes.length
        ? this.orderMeta.find({
            recordType: OrderMetaRecordType.STATE,
            orderCode: { $in: orderCodes },
          }).select('orderCode orderStatus paymentStatus fulfillmentStatus shipmentStatus refundStatus occurredAt')
            .lean().exec()
        : Promise.resolve([]),
      this.wallets.listCurrencies(),
    ]);
    const stateByCode = new Map(states.map(state => [state.orderCode, state]));
    const currencyByCode = new Map(currencies.map(currency => [currency.code, currency]));
    return {
      items: orders.map(order => {
        const currency: any = currencyByCode.get(order.currencyCode);
        return {
          orderCode: order.orderCode,
          channel: order.channel,
          currencyCode: order.currencyCode,
          currency: currency ? { name: currency.name, symbol: currency.symbol, decimals: currency.decimals } : null,
          itemsCount: order.itemsCount,
          grandTotalMinor: order.grandTotalMinor,
          placedAt: order.placedAt,
          paymentMethod: order.paymentMethod ?? null,
          paymentTerms: order.paymentTerms ?? null,
          meta: stateByCode.get(order.orderCode) ?? null,
        };
      }),
    };
  }

  @Get('activities')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List tracked website activity associated with the authenticated customer identity.' })
  async listCustomerActivities(@Req() request: Request) {
    const { member, customer } = await this.resolveCustomer(request);
    const userIds = [customer._id];
    if (Types.ObjectId.isValid(member.id)) userIds.push(new Types.ObjectId(member.id));
    const items = await this.activities.find({ userId: { $in: userIds } })
      .sort({ occurredAt: -1, _id: -1 })
      .limit(50)
      .select('eventName occurredAt pagePath durationMs')
      .lean().exec();
    return {
      items: items.map(item => ({
        eventName: item.eventName,
        occurredAt: item.occurredAt,
        pagePath: item.pagePath ?? null,
        durationMs: item.durationMs ?? null,
      })),
    };
  }

  @Get('addresses')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List the authenticated customer address book.' })
  async listAddresses(@Req() request: Request) {
    const { customer } = await this.resolveCustomer(request);
    const items = await this.addresses.find({
      customerId: customer._id, isActive: true, deletedAt: null,
    }).sort({ isDefault: -1, createdAt: -1 }).lean().exec();
    return items.map(item => this.serializeAddress(item));
  }

  @Post('addresses')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Add an address to the authenticated customer address book.' })
  async createAddress(@Req() request: Request, @Body() input: CreateAddressDto) {
    const { customer } = await this.resolveCustomer(request);
    if (!input.location) throw new BadRequestException('نقطه دقیق نشانی را روی نقشه انتخاب کنید.');
    const addressInput = await this.validateGeography(input);
    const hasDefault = await this.addresses.exists({
      customerId: customer._id, isDefault: true, isActive: true, deletedAt: null,
    });
    const makeDefault = input.isDefault === true || !hasDefault;
    if (makeDefault) {
      await this.addresses.updateMany(
        { customerId: customer._id, isDefault: true },
        { $set: { isDefault: false } },
      ).exec();
    }
    const created = await this.addresses.create({
      ...addressInput, customerId: customer._id, isDefault: makeDefault,
    });
    return this.serializeAddress(created);
  }

  @Patch('addresses/:id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Update an address owned by the authenticated customer.' })
  async updateAddress(
    @Req() request: Request,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() input: UpdateAddressDto,
  ) {
    const { customer } = await this.resolveCustomer(request);
    const existing = await this.addresses.findOne({
      _id: id, customerId: customer._id, isActive: true, deletedAt: null,
    }).lean().exec();
    if (!existing) throw new NotFoundException('نشانی موردنظر پیدا نشد.');
    const provinceCode = input.provinceCode ?? existing.provinceCode;
    const cityCode = input.cityCode ?? existing.cityCode;
    const geographyChanged = provinceCode !== existing.provinceCode || cityCode !== existing.cityCode;
    if (geographyChanged && !input.location) {
      throw new BadRequestException('پس از تغییر استان یا شهر، موقعیت جدید را روی نقشه انتخاب کنید.');
    }
    const location = input.location ?? existing.location;
    if (!location) throw new BadRequestException('نقطه دقیق نشانی را روی نقشه انتخاب کنید.');
    const addressInput = await this.validateGeography({
      ...input,
      provinceCode,
      cityCode,
      location,
    });
    if (input.isDefault === true) {
      await this.addresses.updateMany(
        { customerId: customer._id, isDefault: true },
        { $set: { isDefault: false } },
      ).exec();
    }
    const updated = await this.addresses.findOneAndUpdate(
      { _id: id, customerId: customer._id, isActive: true, deletedAt: null },
      { $set: addressInput },
      { new: true, runValidators: true },
    ).exec();
    if (!updated) throw new NotFoundException('نشانی موردنظر پیدا نشد.');
    if (input.isDefault === false && existing.isDefault) {
      await this.promoteDefault(customer._id, id);
    }
    return this.serializeAddress(updated);
  }

  @Patch('addresses/:id/default')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Set an address as the authenticated customer default.' })
  async setDefaultAddress(@Req() request: Request, @Param('id', ParseObjectIdPipe) id: string) {
    const { customer } = await this.resolveCustomer(request);
    const existing = await this.addresses.exists({
      _id: id, customerId: customer._id, isActive: true, deletedAt: null,
    });
    if (!existing) throw new NotFoundException('نشانی موردنظر پیدا نشد.');
    await this.addresses.updateMany(
      { customerId: customer._id, isDefault: true },
      { $set: { isDefault: false } },
    ).exec();
    const updated = await this.addresses.findOneAndUpdate(
      { _id: id, customerId: customer._id, isActive: true, deletedAt: null },
      { $set: { isDefault: true } },
      { new: true },
    ).exec();
    return this.serializeAddress(updated);
  }

  @Delete('addresses/:id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Soft-delete an address owned by the authenticated customer.' })
  async removeAddress(@Req() request: Request, @Param('id', ParseObjectIdPipe) id: string) {
    const { customer } = await this.resolveCustomer(request);
    const existing = await this.addresses.findOne({
      _id: id, customerId: customer._id, isActive: true, deletedAt: null,
    }).select('isDefault').lean().exec();
    if (!existing) throw new NotFoundException('نشانی موردنظر پیدا نشد.');
    await this.addresses.updateOne(
      { _id: id, customerId: customer._id, isActive: true, deletedAt: null },
      { $set: { isActive: false, isDefault: false, deletedAt: new Date() } },
    ).exec();
    if (existing.isDefault) await this.promoteDefault(customer._id, id);
    return { success: true, id };
  }

  private async promoteDefault(customerId: any, excludedId: string) {
    const next = await this.addresses.findOne({
      customerId, _id: { $ne: excludedId }, isActive: true, deletedAt: null,
    }).sort({ createdAt: 1 }).select('_id').lean().exec();
    if (next) {
      await this.addresses.updateOne(
        { _id: next._id, customerId, isActive: true, deletedAt: null },
        { $set: { isDefault: true } },
      ).exec();
    }
  }

  private async validateGeography<T extends {
    provinceCode?: string; cityCode?: string; province?: string; city?: string;
  }>(input: T): Promise<T> {
    if (!input.provinceCode || !input.cityCode) {
      throw new BadRequestException('استان و شهر را انتخاب کنید.');
    }
    const [province, city] = await Promise.all([
      this.provinces.findOne({
        code: input.provinceCode,
        $or: [{ isActive: true }, { isActive: { $exists: false } }],
      }).select('name').lean().exec(),
      this.cities.findOne({
        code: input.cityCode,
        provinceCode: input.provinceCode,
        $or: [{ isActive: true }, { isActive: { $exists: false } }],
      }).select('name').lean().exec(),
    ]);
    if (!province || !city) throw new BadRequestException('استان یا شهر انتخاب‌شده معتبر نیست.');
    return { ...input, province: province.name, city: city.name };
  }
}
