import {
  Body,
  Controller,
  ForbiddenException,
  BadRequestException,
  NotFoundException,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ArchiveCustomerUseCase } from '../../application/use-cases/archive-customer.use-case';
import { CreateCustomerUseCase } from '../../application/use-cases/create-customer.use-case';
import { GetCustomerUseCase } from '../../application/use-cases/get-customer.use-case';
import { ListCustomersUseCase } from '../../application/use-cases/list-customers.use-case';
import { UpdateCustomerUseCase } from '../../application/use-cases/update-customer.use-case';
import { PlatformRole } from '../../../identity/domain/platform-role';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CustomerRecord } from '../../infrastructure/persistence/customer.schema';
import { OrderRecord } from '../../../orders/infrastructure/persistence/order.schema';
import { BranchDirectory } from '../../../branch-network/application/branch-network.service';
import {
  PanelRequest,
  PanelAccessGuard,
} from '../../../identity/presentation/http/guards/panel-access.guard';
import { RequireAccess } from '../../../identity/presentation/http/guards/require-access.decorator';
import { RequireRoles } from '../../../identity/presentation/http/decorators/require-roles.decorator';
import { ParseObjectIdPipe } from '../../../../platform/http/pipes/parse-object-id.pipe';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { ListCustomersQueryDto } from './dto/list-customers.query.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

@ApiTags('Panel / Customers')
@ApiBearerAuth('panel-access-token')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN, PlatformRole.CUSTOMER_MANAGER, PlatformRole.ZONE_MANAGER, PlatformRole.BRANCH_MANAGER, PlatformRole.BRANCH_STAFF)
@Controller('panel/customer')
export class PanelCustomerController {
  constructor(
    private readonly createCustomer: CreateCustomerUseCase,
    private readonly listCustomers: ListCustomersUseCase,
    private readonly getCustomer: GetCustomerUseCase,
    private readonly updateCustomer: UpdateCustomerUseCase,
    private readonly archiveCustomer: ArchiveCustomerUseCase,
    @InjectModel(CustomerRecord.name) private readonly customerModel: Model<CustomerRecord>,
    @InjectModel(OrderRecord.name) private readonly orderModel: Model<OrderRecord>,
    private readonly branchDirectory: BranchDirectory,
  ) {}

  private isGlobal(user: PanelRequest['user']) { return user.roles.includes(PlatformRole.PLATFORM_ADMIN) || user.roles.includes(PlatformRole.CUSTOMER_MANAGER); }
  private zoneIds(user: PanelRequest['user']) { return [...new Set(user.assignments.map(item => item.zoneId))]; }
  private async resolveCustomerZone(provinceCode: string | undefined, user: PanelRequest['user']) {
    if (!provinceCode) {
      if (!this.isGlobal(user)) throw new BadRequestException('Select a province so the customer can be assigned to its zone.');
      return null;
    }
    const zone = await this.branchDirectory.resolveActiveZoneByProvince(provinceCode);
    if (!zone) {
      if (!this.isGlobal(user)) throw new BadRequestException('No active zone is configured for the selected province.');
      return null;
    }
    if (!this.isGlobal(user) && !this.zoneIds(user).includes(String(zone._id))) throw new ForbiddenException('The selected province is outside your zone scope.');
    return String(zone._id);
  }
  private async assertCustomerScope(id: string, user: PanelRequest['user']) {
    if (this.isGlobal(user)) return;
    const zones = this.zoneIds(user);
    if (!zones.length) throw new ForbiddenException('No active zone assignment is available for this account.');
    const exists = await this.customerModel.exists({ _id: id, zoneId: { $in: zones } });
    if (!exists) throw new NotFoundException('Customer not found.');
  }

  @Post()
  @RequireAccess('customer.create')
  @ApiOperation({ summary: 'Create a platform customer profile.' })
  @ApiCreatedResponse({ description: 'Customer profile created.' })
  async create(@Body() input: CreateCustomerDto, @Req() request: PanelRequest) {
    return this.createCustomer.execute({
      ...input,
      zoneId: await this.resolveCustomerZone(input.provinceCode, request.user),
      actorId: request.user.userId,
    });
  }

  @Get()
  @RequireAccess('customer.read')
  @ApiOperation({ summary: 'List customers with pagination and search.' })
  @ApiOkResponse({ description: 'Paginated customer list.' })
  async list(@Query() query: ListCustomersQueryDto, @Req() request: PanelRequest) {
    const global = this.isGlobal(request.user);
    const zoneIds = global ? undefined : this.zoneIds(request.user);
    if (!global && !zoneIds?.length) throw new ForbiddenException('No active zone assignment is available for this account.');

    let selectedZoneId = query.zoneId;
    if (selectedZoneId) {
      if (!global && !zoneIds?.includes(selectedZoneId)) {
        throw new ForbiddenException('The selected zone is outside your customer management scope.');
      }
      await this.branchDirectory.getActiveZone(selectedZoneId);
    }

    let customerIds: string[] | undefined;
    if (query.branchId) {
      const branch = await this.branchDirectory.getActiveBranch(query.branchId);
      const branchZoneId = String(branch.zoneId);
      if (selectedZoneId && selectedZoneId !== branchZoneId) {
        throw new BadRequestException('The selected branch does not belong to the selected zone.');
      }
      if (!global) {
        const hasBranchScope = request.user.assignments.some(item =>
          item.branchId === query.branchId ||
          (item.roleCode === 'zone_manager' && item.zoneId === branchZoneId),
        );
        if (!hasBranchScope) throw new ForbiddenException('The selected branch is outside your customer management scope.');
      }
      selectedZoneId = branchZoneId;
      const buyers = await this.orderModel.distinct('buyerId', {
        branchId: new Types.ObjectId(query.branchId),
        buyerId: { $ne: null },
      }).exec();
      customerIds = buyers.map(id => String(id));
    }

    return this.listCustomers.execute({
      ...query,
      zoneIds,
      ...(selectedZoneId ? { zoneId: selectedZoneId } : {}),
      ...(customerIds ? { customerIds } : {}),
    });
  }

  @Get(':id')
  @RequireAccess('customer.read')
  @ApiOperation({ summary: 'Get one customer by identifier.' })
  async get(@Param('id', ParseObjectIdPipe) id: string, @Req() request: PanelRequest) {
    await this.assertCustomerScope(id, request.user);
    return this.getCustomer.execute(id);
  }

  @Patch(':id')
  @RequireAccess('customer.update')
  @ApiOperation({ summary: 'Update a customer profile.' })
  update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() input: UpdateCustomerDto,
    @Req() request: PanelRequest,
  ) {
    return this.assertCustomerScope(id, request.user).then(async () => this.updateCustomer.execute({
      id,
      actorId: request.user.userId,
      changes: { ...input, ...(input.provinceCode !== undefined ? { zoneId: await this.resolveCustomerZone(input.provinceCode, request.user) } : {}) },
    }));
  }

  @Delete(':id')
  @RequireAccess('customer.archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive a customer without physically deleting the record.' })
  async archive(@Param('id', ParseObjectIdPipe) id: string, @Req() request: PanelRequest) {
    await this.assertCustomerScope(id, request.user);
    return this.archiveCustomer.execute({
      id,
      actorId: request.user.userId,
    });
  }
}
