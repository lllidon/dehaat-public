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
import { AddressRecord } from '../../infrastructure/persistence/address.schema';
import { MemberAccountRecord } from '../../../identity/infrastructure/persistence/member-identity.schema';
import { OrganizationMembershipRecord, OrganizationRecord } from '../../../organization/infrastructure/persistence/organization.schema';
import { MembershipStatus } from '../../../organization/domain/organization-status';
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
    @InjectModel(AddressRecord.name) private readonly addressModel: Model<AddressRecord>,
    @InjectModel(MemberAccountRecord.name) private readonly memberAccountModel: Model<MemberAccountRecord>,
    @InjectModel(OrganizationMembershipRecord.name) private readonly membershipModel: Model<OrganizationMembershipRecord>,
    @InjectModel(OrganizationRecord.name) private readonly organizationModel: Model<OrganizationRecord>,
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

    const result = await this.listCustomers.execute({
      ...query,
      zoneIds,
      ...(selectedZoneId ? { zoneId: selectedZoneId } : {}),
      ...(customerIds ? { customerIds } : {}),
    });
    return this.enrichCustomerDirectory(result);
  }

  /**
   * Enriches the paginated customer rows with their default address and any
   * active organization relationship belonging to the linked member account.
   * The customer record remains the source of truth for customer identity;
   * organization membership determines whether the person is a platform partner.
   */
  private async enrichCustomerDirectory(result: any) {
    const items = Array.isArray(result?.items) ? result.items : [];
    if (!items.length) return result;

    const customerIds: Types.ObjectId[] = items
      .filter((item: any) => Types.ObjectId.isValid(item.id))
      .map((item: any) => new Types.ObjectId(item.id));
    if (!customerIds.length) return result;

    const validCustomerIds = new Set<string>(customerIds.map((id: Types.ObjectId) => id.toString()));
    const customerIdByMobile = new Map<string, string>();
    for (const item of items) {
      const mobile = String(item.mobile || '');
      if (mobile) customerIdByMobile.set(mobile, String(item.id));
    }
    const [addressRecords, memberRecords] = await Promise.all([
      this.addressModel.find({
        customerId: { $in: customerIds },
        isActive: true,
        deletedAt: null,
      }).sort({ isDefault: -1, createdAt: -1 }).lean().exec(),
      this.memberAccountModel.find({
        $or: [
          { customerId: { $in: customerIds } },
          { phone: { $in: [...customerIdByMobile.keys()].filter(Boolean) } },
        ],
      }).select('_id customerId phone').lean().exec(),
    ]);

    const addressByCustomer = new Map<string, any>();
    for (const address of addressRecords) {
      const key = String(address.customerId);
      if (!addressByCustomer.has(key)) addressByCustomer.set(key, address);
    }

    const customerIdByMember = new Map<string, string>();
    for (const member of memberRecords) {
      const memberId = String(member._id);
      const explicitCustomerId = member.customerId ? String(member.customerId) : '';
      const customerId = validCustomerIds.has(explicitCustomerId)
        ? explicitCustomerId
        : customerIdByMobile.get(String(member.phone || ''));
      if (customerId) customerIdByMember.set(memberId, customerId);
    }

    const memberIds = [...customerIdByMember.keys()].map(id => new Types.ObjectId(id));
    const memberships = memberIds.length
      ? await this.membershipModel.find({
          userId: { $in: memberIds },
          status: MembershipStatus.ACTIVE,
        }).select('organizationId userId roles').lean().exec()
      : [];
    const organizationIds = [...new Set(memberships.map(item => String(item.organizationId)))];
    const organizationQuery: Record<string, any> = { archivedAt: null };
    const organizationConditions: Record<string, any>[] = [];
    if (organizationIds.length) {
      organizationConditions.push({ _id: { $in: organizationIds.map(id => new Types.ObjectId(id)) } });
    }
    if (memberIds.length) organizationConditions.push({ ownerUserId: { $in: memberIds } });
    if (organizationConditions.length) organizationQuery.$or = organizationConditions;

    const organizations = organizationConditions.length
      ? await this.organizationModel.find(organizationQuery)
          .select('_id name code type ownerUserId status').lean().exec()
      : [];

    const membershipsByUser = new Map<string, any[]>();
    for (const membership of memberships) {
      const key = String(membership.userId);
      const values = membershipsByUser.get(key) || [];
      values.push(membership);
      membershipsByUser.set(key, values);
    }

    const organizationsById = new Map<string, any>();
    for (const organization of organizations) organizationsById.set(String(organization._id), organization);
    const organizationPriority: Record<string, number> = {
      producer: 0,
      logistics_provider: 1,
      company: 2,
      sole_proprietor: 2,
      cooperative: 2,
      trade_partner: 2,
      platform: 3,
    };
    const natureForType = (type: string) => {
      if (type === 'producer') return 'producer';
      if (type === 'logistics_provider') return 'logistics';
      if (['company', 'sole_proprietor', 'cooperative', 'trade_partner'].includes(type)) return 'business';
      if (type === 'platform') return 'platform';
      return 'customer';
    };

    return {
      ...result,
      items: items.map((customer: any) => {
        const customerId = String(customer.id);
        const linkedMemberIds = [...customerIdByMember.entries()]
          .filter(([, linkedCustomerId]) => linkedCustomerId === customerId)
          .map(([memberId]) => memberId);
        const relatedOrganizations = new Map<string, any>();

        for (const memberId of linkedMemberIds) {
          const memberMemberships = membershipsByUser.get(memberId) || [];
          for (const membership of memberMemberships) {
            const organizationId = String(membership.organizationId);
            const organization = organizationsById.get(organizationId);
            if (organization) {
              relatedOrganizations.set(organizationId, {
                ...organization,
                roles: membership.roles || [],
              });
            }
          }
          for (const organization of organizations) {
            if (String(organization.ownerUserId) === memberId) {
              const organizationId = String(organization._id);
              const existing = relatedOrganizations.get(organizationId);
              relatedOrganizations.set(organizationId, {
                ...organization,
                roles: [...new Set([...(existing?.roles || []), 'owner'])],
              });
            }
          }
        }

        const linked = [...relatedOrganizations.values()].sort(
          (a, b) => (organizationPriority[a.type] ?? 10) - (organizationPriority[b.type] ?? 10),
        );
        const primaryOrganization = linked[0];
        const address = addressByCustomer.get(customerId);
        const nature = primaryOrganization ? natureForType(primaryOrganization.type) : 'customer';

        return {
          ...customer,
          ...(address ? {
            provinceCode: address.provinceCode || customer.provinceCode,
            cityCode: address.cityCode || customer.cityCode,
            province: address.province || customer.province,
            city: address.city || customer.city,
            address: address.fullAddress || customer.address,
            postalCode: address.postalCode || customer.postalCode,
          } : {}),
          isCollaborator: linked.length > 0,
          nature,
          collaboratorOrganizationName: primaryOrganization?.name || null,
          collaboratorOrganizations: linked.map(organization => ({
            id: String(organization._id),
            name: organization.name,
            code: organization.code,
            type: organization.type,
            status: organization.status,
            roles: organization.roles || [],
          })),
        };
      }),
    };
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
