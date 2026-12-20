import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Model } from 'mongoose';
import { RequireAccess } from '../../../identity/presentation/http/guards/require-access.decorator';
import { PanelAccessGuard, PanelRequest } from '../../../identity/presentation/http/guards/panel-access.guard';
import { PlatformRole } from '../../../identity/domain/platform-role';
import { RequireRoles } from '../../../identity/presentation/http/decorators/require-roles.decorator';
import { ParseObjectIdPipe } from '../../../../platform/http/pipes/parse-object-id.pipe';
import { AddressRecord } from '../../infrastructure/persistence/address.schema';
import { CustomerRecord } from '../../infrastructure/persistence/customer.schema';
import { CreateAddressDto, UpdateAddressDto } from './dto/address.dto';
import { CityRecord, ProvinceRecord } from '../../../geography/infrastructure/persistence/geography.schema';

@ApiTags('Panel / Customer Addresses')
@ApiBearerAuth('panel-access-token')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN, PlatformRole.CUSTOMER_MANAGER, PlatformRole.ZONE_MANAGER, PlatformRole.BRANCH_MANAGER, PlatformRole.BRANCH_STAFF)
@Controller('panel/customers/:customerId/addresses')
export class AddressController {
  constructor(
    @InjectModel(AddressRecord.name) private readonly addresses: Model<AddressRecord>,
    @InjectModel(CustomerRecord.name) private readonly customers: Model<CustomerRecord>,
    @InjectModel(ProvinceRecord.name) private readonly provinces: Model<ProvinceRecord>,
    @InjectModel(CityRecord.name) private readonly cities: Model<CityRecord>,
  ) {}

  @Get()
  @RequireAccess('customer.address.read')
  @ApiOperation({ summary: 'List active addresses belonging to a customer.' })
  @ApiOkResponse({ description: 'Customer address book.' })
  async list(@Param('customerId', ParseObjectIdPipe) customerId: string, @Req() request: PanelRequest) {
    await this.ensureCustomer(customerId, request.user);
    return this.addresses.find({ customerId, isActive: true, deletedAt: null })
      .sort({ isDefault: -1, createdAt: -1 }).lean().exec();
  }

  @Post()
  @RequireAccess('customer.address.create')
  @ApiOperation({ summary: 'Add an address to a customer address book.' })
  @ApiCreatedResponse({ description: 'Created address.' })
  async create(
    @Param('customerId', ParseObjectIdPipe) customerId: string,
    @Body() body: CreateAddressDto,
    @Req() request: PanelRequest,
  ) {
    await this.ensureCustomer(customerId, request.user);
    if (!body.location) throw new BadRequestException('Select the address location on the map before saving.');
    const addressInput = await this.validateGeography(body);
    const currentDefault = await this.addresses.findOne({
      customerId, isDefault: true, isActive: true, deletedAt: null,
    }).select('_id').lean().exec();
    const makeDefault = body.isDefault === true || !currentDefault;
    if (makeDefault) {
      await this.addresses.updateMany({ customerId, isDefault: true }, { $set: { isDefault: false } });
    }
    return this.addresses.create({ ...addressInput, isDefault: makeDefault, customerId });
  }

  @Patch(':id')
  @RequireAccess('customer.address.update')
  @ApiOperation({ summary: 'Update an address.' })
  async update(
    @Param('customerId', ParseObjectIdPipe) customerId: string,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() body: UpdateAddressDto,
    @Req() request: PanelRequest,
  ) {
    await this.ensureCustomer(customerId, request.user);
    const existing = await this.addresses.findOne({
      _id: id, customerId, isActive: true, deletedAt: null,
    }).select('location provinceCode cityCode').lean().exec();
    if (!existing) throw new NotFoundException('Address not found.');
    const nextProvinceCode = body.provinceCode ?? existing.provinceCode;
    const nextCityCode = body.cityCode ?? existing.cityCode;
    const geographyChanged =
      nextProvinceCode !== existing.provinceCode || nextCityCode !== existing.cityCode;
    if (geographyChanged && !body.location) {
      throw new BadRequestException('Select a new map location after changing the province or city.');
    }
    const location = body.location ?? existing.location;
    if (!location) throw new BadRequestException('Select the address location on the map before saving.');
    const addressInput = await this.validateGeography({ ...body, provinceCode: nextProvinceCode, cityCode: nextCityCode, location });
    if (body.isDefault === true) {
      await this.addresses.updateMany({ customerId, isDefault: true }, { $set: { isDefault: false } });
    }
    const document = await this.addresses.findOneAndUpdate(
      { _id: id, customerId, isActive: true, deletedAt: null },
      { $set: addressInput },
      { returnDocument: 'after', runValidators: true },
    ).exec();
    if (!document) throw new NotFoundException('Address not found.');
    return document;
  }

  @Patch(':id/default')
  @RequireAccess('customer.address.update')
  @ApiOperation({ summary: 'Set one address as the customer default.' })
  async setDefault(
    @Param('customerId', ParseObjectIdPipe) customerId: string,
    @Param('id', ParseObjectIdPipe) id: string,
    @Req() request: PanelRequest,
  ) {
    await this.ensureCustomer(customerId, request.user);
    const existing = await this.addresses.findOne({
      _id: id, customerId, isActive: true, deletedAt: null,
    }).select('_id').lean().exec();
    if (!existing) throw new NotFoundException('Address not found.');
    await this.addresses.updateMany({ customerId }, { $set: { isDefault: false } });
    const document = await this.addresses.findOneAndUpdate(
      { _id: id, customerId, isActive: true, deletedAt: null },
      { $set: { isDefault: true } },
      { returnDocument: 'after' },
    ).exec();
    if (!document) throw new NotFoundException('Address not found.');
    return document;
  }

  @Delete(':id')
  @RequireAccess('customer.address.delete')
  @ApiOperation({ summary: 'Soft-delete an address and promote another default when needed.' })
  async remove(
    @Param('customerId', ParseObjectIdPipe) customerId: string,
    @Param('id', ParseObjectIdPipe) id: string,
    @Req() request: PanelRequest,
  ) {
    await this.ensureCustomer(customerId, request.user);
    const before = await this.addresses.findOne({ _id: id, customerId, isActive: true, deletedAt: null })
      .select('isDefault').lean().exec();
    const wasDefault = before?.isDefault === true;
    const document = await this.addresses.findOneAndUpdate(
      { _id: id, customerId, isActive: true, deletedAt: null },
      { $set: { isActive: false, isDefault: false, deletedAt: new Date() } },
      { returnDocument: 'after' },
    ).exec();
    if (!document) throw new NotFoundException('Address not found.');
    if (wasDefault) {
      const next = await this.addresses.findOne({
        customerId, isActive: true, deletedAt: null,
      }).sort({ createdAt: 1 }).select('_id').lean().exec();
      if (next) {
        await this.addresses.updateOne(
          { _id: next._id, customerId, isActive: true, deletedAt: null },
          { $set: { isDefault: true } },
        ).exec();
      }
    }
    return { success: true, id: document.id };
  }


  private async validateGeography<T extends {
    provinceCode?: string; cityCode?: string; province?: string; city?: string;
  }>(input: T): Promise<T> {
    if (!input.provinceCode && !input.cityCode) return input;
    if (!input.provinceCode || !input.cityCode) {
      throw new BadRequestException('Both province and city must be selected.');
    }
    const [province, city] = await Promise.all([
      this.provinces.findOne({ code: input.provinceCode, $or: [{ isActive: true }, { isActive: { $exists: false } }] }).select('name').lean().exec(),
      this.cities.findOne({ code: input.cityCode, provinceCode: input.provinceCode, $or: [{ isActive: true }, { isActive: { $exists: false } }] }).select('name').lean().exec(),
    ]);
    if (!province || !city) throw new BadRequestException('Selected province or city is invalid.');
    return { ...input, province: province.name, city: city.name };
  }

  private async ensureCustomer(id: string, user: PanelRequest['user']) {
    const global = user.roles.includes(PlatformRole.PLATFORM_ADMIN) || user.roles.includes(PlatformRole.CUSTOMER_MANAGER);
    const filter: Record<string, any> = { _id: id };
    if (!global) {
      const zoneIds = [...new Set(user.assignments.map(item => item.zoneId))];
      if (!zoneIds.length) throw new ForbiddenException('No active zone assignment is available for this account.');
      filter.zoneId = { $in: zoneIds };
    }
    if (!await this.customers.findOne(filter).select('_id').lean().exec()) throw new NotFoundException('Customer not found.');
  }
}

