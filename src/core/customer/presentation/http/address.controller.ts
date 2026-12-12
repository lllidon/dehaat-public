import { Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Model } from 'mongoose';
import { RequireAccess } from '../../../identity/presentation/http/guards/require-access.decorator';
import { PanelAccessGuard } from '../../../identity/presentation/http/guards/panel-access.guard';
import { PlatformRole } from '../../../identity/domain/platform-role';
import { RequireRoles } from '../../../identity/presentation/http/decorators/require-roles.decorator';
import { ParseObjectIdPipe } from '../../../../platform/http/pipes/parse-object-id.pipe';
import { AddressRecord } from '../../infrastructure/persistence/address.schema';
import { CustomerRecord } from '../../infrastructure/persistence/customer.schema';
import { CreateAddressDto, UpdateAddressDto } from './dto/address.dto';

@ApiTags('Panel / Customer Addresses')
@ApiBearerAuth('panel-access-token')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN, PlatformRole.CUSTOMER_MANAGER)
@Controller('panel/customers/:customerId/addresses')
export class AddressController {
  constructor(
    @InjectModel(AddressRecord.name) private readonly addresses: Model<AddressRecord>,
    @InjectModel(CustomerRecord.name) private readonly customers: Model<CustomerRecord>,
  ) {}

  @Get()
  @RequireAccess('customer.address.read')
  @ApiOperation({ summary: 'List active addresses belonging to a customer.' })
  @ApiOkResponse({ description: 'Customer address book.' })
  async list(@Param('customerId', ParseObjectIdPipe) customerId: string) {
    await this.ensureCustomer(customerId);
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
  ) {
    await this.ensureCustomer(customerId);
    const currentDefault = await this.addresses.findOne({
      customerId, isDefault: true, isActive: true, deletedAt: null,
    }).select('_id').lean().exec();
    const makeDefault = body.isDefault === true || !currentDefault;
    if (makeDefault) {
      await this.addresses.updateMany({ customerId, isDefault: true }, { $set: { isDefault: false } });
    }
    return this.addresses.create({ ...body, isDefault: makeDefault, customerId });
  }

  @Patch(':id')
  @RequireAccess('customer.address.update')
  @ApiOperation({ summary: 'Update an address.' })
  async update(
    @Param('customerId', ParseObjectIdPipe) customerId: string,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() body: UpdateAddressDto,
  ) {
    if (body.isDefault === true) {
      await this.addresses.updateMany({ customerId, isDefault: true }, { $set: { isDefault: false } });
    }
    const before = await this.addresses.findOne({ _id: id, customerId, isActive: true, deletedAt: null }).select('isDefault').lean().exec();
    const wasDefault = before?.isDefault === true;
    const document = await this.addresses.findOneAndUpdate(
      { _id: id, customerId, isActive: true, deletedAt: null },
      { $set: body },
      { new: true, runValidators: true },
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
  ) {
    const document = await this.addresses.findOne({
      _id: id, customerId, isActive: true, deletedAt: null,
    }).exec();
    if (!document) throw new NotFoundException('Address not found.');
    await this.addresses.updateMany({ customerId }, { $set: { isDefault: false } });
    document.isDefault = true;
    await document.save();
    return document;
  }

  @Delete(':id')
  @RequireAccess('customer.address.delete')
  @ApiOperation({ summary: 'Soft-delete an address and promote another default when needed.' })
  async remove(
    @Param('customerId', ParseObjectIdPipe) customerId: string,
    @Param('id', ParseObjectIdPipe) id: string,
  ) {
    const before = await this.addresses.findOne({ _id: id, customerId, isActive: true, deletedAt: null })
      .select('isDefault').lean().exec();
    const wasDefault = before?.isDefault === true;
    const document = await this.addresses.findOneAndUpdate(
      { _id: id, customerId, isActive: true, deletedAt: null },
      { $set: { isActive: false, isDefault: false, deletedAt: new Date() } },
      { new: true },
    ).exec();
    if (!document) throw new NotFoundException('Address not found.');
    if (wasDefault) {
      const next = await this.addresses.findOne({
        customerId, isActive: true, deletedAt: null,
      }).sort({ createdAt: 1 }).exec();
      if (next) {
        next.isDefault = true;
        await next.save();
      }
    }
    return { success: true, id: document.id };
  }

  private async ensureCustomer(id: string) {
    if (!await this.customers.findById(id).select('_id').lean().exec()) {
      throw new NotFoundException('Customer not found.');
    }
  }
}
