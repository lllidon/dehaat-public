import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Inject } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { PlatformRole } from '../../identity/domain/platform-role';
import { PlatformUserRecord } from '../../identity/infrastructure/persistence/platform-user.schema';
import { PermissionRecord, StaffAssignmentRecord } from '../../identity/infrastructure/persistence/iam.schema';
import { PASSWORD_HASHER, PasswordHasher } from '../../identity/application/ports/password-hasher';
import { ProvinceRecord, CityRecord } from '../../geography/infrastructure/persistence/geography.schema';
import { PanelPrincipal } from '../../identity/presentation/http/guards/panel-access.guard';
import { ZoneRecord, BranchRecord } from '../infrastructure/persistence/branch-network.schema';
import { CustomerRecord } from '../../customer/infrastructure/persistence/customer.schema';
import { CreateBranchDto, CreateStaffDto, CreateZoneDto, UpdateBranchDto, UpdateStaffDto, UpdateZoneDto } from '../presentation/http/dto/branch-network.dto';

const ROLE_PERMISSIONS: Record<string, string[]> = {
  zone_manager: ['structure.zone.read','structure.branch.read','structure.branch.create','structure.branch.update','structure.staff.read','structure.staff.create','structure.staff.update','customer.read','customer.create','customer.update','customer.archive','customer.address.read','customer.address.create','customer.address.update','customer.address.delete','order.read','order.manage','order.assign','order.financial.read'],
  branch_manager: ['structure.zone.read','structure.branch.read','structure.staff.read','structure.staff.create','structure.staff.update','customer.read','customer.create','customer.update','customer.address.read','customer.address.create','customer.address.update','customer.address.delete','order.read','order.manage','order.financial.read'],
  sales: ['structure.zone.read','structure.branch.read','customer.read','customer.create','customer.update','customer.address.read','customer.address.create','customer.address.update','order.read','order.accept','order.manage','order.financial.read','order.payment.submit'],
  warehouse: ['structure.zone.read','structure.branch.read','customer.read','customer.address.read','order.read','order.manage'],
  finance: ['structure.zone.read','structure.branch.read','customer.read','customer.address.read','order.read','order.financial.read','order.payment.review'],
  branch_staff: ['structure.zone.read','structure.branch.read','customer.read','customer.address.read','order.read'],
};
const PLATFORM_ROLE: Record<string, PlatformRole> = {
  zone_manager: PlatformRole.ZONE_MANAGER,
  branch_manager: PlatformRole.BRANCH_MANAGER,
  sales: PlatformRole.BRANCH_STAFF,
  warehouse: PlatformRole.BRANCH_STAFF,
  finance: PlatformRole.BRANCH_STAFF,
  branch_staff: PlatformRole.BRANCH_STAFF,
};
const GLOBAL_ROLES = [PlatformRole.PLATFORM_ADMIN];

@Injectable()
export class BranchDirectory {
  constructor(
    @InjectModel(ZoneRecord.name) private readonly zones: Model<ZoneRecord>,
    @InjectModel(BranchRecord.name) private readonly branches: Model<BranchRecord>,
  ) {}
  resolveActiveZoneByProvince(provinceCode: string) {
    return this.zones.findOne({ provinceCode: String(provinceCode).trim(), isActive: true }).lean().exec();
  }
  async getActiveBranch(branchId: string) {
    if (!Types.ObjectId.isValid(branchId)) throw new BadRequestException('Invalid branch identifier.');
    const branch = await this.branches.findOne({ _id: branchId, isActive: true }).lean().exec();
    if (!branch) throw new NotFoundException('Active branch not found.');
    return branch;
  }
  async getActiveZone(zoneId: string) {
    if (!Types.ObjectId.isValid(zoneId)) throw new BadRequestException('Invalid zone identifier.');
    const zone = await this.zones.findOne({ _id: zoneId, isActive: true }).lean().exec();
    if (!zone) throw new NotFoundException('Active zone not found.');
    return zone;
  }
}

@Injectable()
export class BranchNetworkService {
  constructor(
    @InjectModel(ZoneRecord.name) private readonly zones: Model<ZoneRecord>,
    @InjectModel(BranchRecord.name) private readonly branches: Model<BranchRecord>,
    @InjectModel(ProvinceRecord.name) private readonly provinces: Model<ProvinceRecord>,
    @InjectModel(CityRecord.name) private readonly cities: Model<CityRecord>,
    @InjectModel(PlatformUserRecord.name) private readonly users: Model<PlatformUserRecord>,
    @InjectModel(StaffAssignmentRecord.name) private readonly assignments: Model<StaffAssignmentRecord>,
    @InjectModel(PermissionRecord.name) private readonly permissions: Model<PermissionRecord>,
    @InjectModel(CustomerRecord.name) private readonly customers: Model<CustomerRecord>,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
  ) {}

  private isGlobal(actor: PanelPrincipal) { return actor.roles.some(role => GLOBAL_ROLES.includes(role)); }
  private canReadAllStructure(actor: PanelPrincipal) { return this.isGlobal(actor) || actor.roles.includes(PlatformRole.CUSTOMER_MANAGER); }
  private zoneIds(actor: PanelPrincipal) { return [...new Set(actor.assignments.map(item => item.zoneId))]; }
  private branchIds(actor: PanelPrincipal) { return [...new Set(actor.assignments.map(item => item.branchId).filter((id): id is string => Boolean(id)))]; }
  private async assertZoneAccess(actor: PanelPrincipal, zoneId: string, manage = false) {
    if (this.isGlobal(actor)) return;
    const assignments = actor.assignments.filter(item => item.zoneId === zoneId);
    if (!assignments.length) throw new ForbiddenException('You do not have access to this zone.');
    if (manage && !assignments.some(item => item.roleCode === 'zone_manager')) throw new ForbiddenException('Only the zone manager can manage branches in this zone.');
  }
  private async assertBranchAccess(actor: PanelPrincipal, branchId: string, manage = false) {
    if (!Types.ObjectId.isValid(branchId)) throw new BadRequestException('Invalid branch identifier.');
    const branch = await this.branches.findById(branchId).lean().exec();
    if (!branch) throw new NotFoundException('Branch not found.');
    await this.assertZoneAccess(actor, String(branch.zoneId), manage);
    if (!this.isGlobal(actor) && !actor.assignments.some(item => item.branchId === branchId || (item.roleCode === 'zone_manager' && item.zoneId === String(branch.zoneId)))) {
      throw new ForbiddenException('You do not have access to this branch.');
    }
    return branch;
  }

  listStaffRoles() { return Object.entries(ROLE_PERMISSIONS).map(([code, permissions]) => ({ code, permissions })); }

  async listZones(actor: PanelPrincipal) {
    const filter: Record<string, any> = {};
    if (!this.canReadAllStructure(actor)) filter._id = { $in: this.zoneIds(actor).map(id => new Types.ObjectId(id)) };
    return this.zones.find(filter).populate('managerUserId','firstName lastName email phone username').sort({name:1}).lean().exec();
  }
  async createZone(input: CreateZoneDto, actor: PanelPrincipal) {
    if (!actor.roles.includes(PlatformRole.PLATFORM_ADMIN)) throw new ForbiddenException('Only the platform administrator can create zones.');
    const province = await this.provinces.findOne({ code: input.provinceCode, $or: [{ isActive: true }, { isActive: { $exists: false } }] }).lean().exec();
    if (!province) throw new BadRequestException('Select a valid active province.');
    const code = (input.code || 'Z-' + province.code).toUpperCase();
    try {
      const actorId = new Types.ObjectId(actor.userId);
      const zone = await this.zones.create({ code, name: input.name?.trim() || province.name.trim(), provinceCode: province.code, provinceName: province.name.trim(), description: input.description?.trim(), createdBy: actorId, updatedBy: actorId });
      await this.customers.updateMany({ provinceCode: province.code, $or: [{ zoneId: null }, { zoneId: { $exists: false } }] }, { $set: { zoneId: zone._id } }).exec();
      return zone;
    } catch (error: any) {
      if (error?.code === 11000) throw new ConflictException('A zone already exists for this province or code.');
      throw error;
    }
  }
  async updateZone(zoneId: string, input: UpdateZoneDto, actor: PanelPrincipal) {
    if (!actor.roles.includes(PlatformRole.PLATFORM_ADMIN)) throw new ForbiddenException('Only the platform administrator can update zones.');
    const zone = await this.zones.findByIdAndUpdate(zoneId, { $set: { ...input, updatedBy: new Types.ObjectId(actor.userId) } }, { returnDocument: 'after', runValidators: true }).populate('managerUserId','firstName lastName email phone username').exec();
    if (!zone) throw new NotFoundException('Zone not found.');
    if (input.isActive === false) {
      await this.branches.updateMany({ zoneId: zone._id }, { $set: { isActive: false } }).exec();
      const affected = await this.assignments.find({ zoneId: zone._id, status: 'active' }).select('userId').lean().exec();
      await this.assignments.updateMany({ zoneId: zone._id, status: 'active' }, { $set: { status: 'inactive', effectiveUntil: new Date() } }).exec();
      for (const userId of [...new Set(affected.map(item => String(item.userId)))]) await this.syncUserRoles(userId);
      await this.zones.updateOne({ _id: zone._id }, { $set: { managerUserId: null } }).exec();
      await this.branches.updateMany({ zoneId: zone._id }, { $set: { managerUserId: null } }).exec();
      zone.managerUserId = null;
    }
    return zone;
  }
  async listBranches(zoneId: string, actor: PanelPrincipal) {
    if (!this.canReadAllStructure(actor)) await this.assertZoneAccess(actor, zoneId);
    const filter: Record<string, any> = { zoneId };
    if (!this.canReadAllStructure(actor) && !actor.assignments.some(item => item.roleCode === 'zone_manager' && item.zoneId === zoneId)) {
      filter._id = { $in: this.branchIds(actor).map(id => new Types.ObjectId(id)) };
    }
    return this.branches.find(filter).populate('managerUserId','firstName lastName email phone username').sort({name:1}).lean().exec();
  }
  async createBranch(zoneId: string, input: CreateBranchDto, actor: PanelPrincipal) {
    await this.assertZoneAccess(actor, zoneId, true);
    if (!this.isGlobal(actor) && !actor.assignments.some(item => item.roleCode === 'zone_manager' && item.zoneId === zoneId)) throw new ForbiddenException('Only a zone manager or platform administrator can create branches.');
    const zone = await this.zones.findOne({ _id: zoneId, isActive: true }).lean().exec();
    if (!zone) throw new NotFoundException('Active zone not found.');
    if (input.cityCode) {
      const city = await this.cities.findOne({ code: input.cityCode, provinceCode: zone.provinceCode, $or: [{ isActive: true }, { isActive: { $exists: false } }] }).lean().exec();
      if (!city) throw new BadRequestException('The selected city does not belong to this zone province.');
    }
    try {
      const actorId = new Types.ObjectId(actor.userId);
      return await this.branches.create({ ...input, code: input.code.toUpperCase(), zoneId: zone._id, createdBy: actorId, updatedBy: actorId });
    } catch (error: any) {
      if (error?.code === 11000) throw new ConflictException('Branch code already exists.');
      throw error;
    }
  }
  async updateBranch(branchId: string, input: UpdateBranchDto, actor: PanelPrincipal) {
    await this.assertBranchAccess(actor, branchId, true);
    const branch = await this.branches.findByIdAndUpdate(branchId, { $set: { ...input, updatedBy: new Types.ObjectId(actor.userId) } }, { returnDocument: 'after', runValidators: true }).populate('managerUserId','firstName lastName email phone username').exec();
    if (!branch) throw new NotFoundException('Branch not found.');
    if (input.isActive === false) {
      const affected = await this.assignments.find({ branchId: branch._id, status: 'active' }).select('userId').lean().exec();
      await this.assignments.updateMany({ branchId: branch._id, status: 'active' }, { $set: { status: 'inactive', effectiveUntil: new Date() } }).exec();
      for (const userId of [...new Set(affected.map(item => String(item.userId)))]) await this.syncUserRoles(userId);
      await this.branches.updateOne({ _id: branch._id }, { $set: { managerUserId: null } }).exec();
      branch.managerUserId = null;
    }
    return branch;
  }

  async listStaff(actor: PanelPrincipal, zoneId?: string, branchId?: string) {
    const filter: Record<string, any> = {};
    if (zoneId && !Types.ObjectId.isValid(zoneId)) throw new BadRequestException('Invalid zone identifier.');
    if (branchId && !Types.ObjectId.isValid(branchId)) throw new BadRequestException('Invalid branch identifier.');
    if (branchId) {
      await this.assertBranchAccess(actor, branchId);
      filter.branchId = new Types.ObjectId(branchId);
    } else if (zoneId) {
      await this.assertZoneAccess(actor, zoneId);
      filter.zoneId = new Types.ObjectId(zoneId);
      if (!this.isGlobal(actor) && !actor.assignments.some(item => item.roleCode === 'zone_manager' && item.zoneId === zoneId)) {
        filter.branchId = { $in: this.branchIds(actor).map(id => new Types.ObjectId(id)) };
      }
    } else if (!this.isGlobal(actor)) {
      filter.$or = [
        { zoneId: { $in: this.zoneIds(actor).map(id => new Types.ObjectId(id)) }, branchId: null },
        { branchId: { $in: this.branchIds(actor).map(id => new Types.ObjectId(id)) } },
      ];
    }
    return this.assignments.find(filter).populate('userId','firstName lastName email phone username isActive').sort({createdAt:-1}).lean().exec();
  }
  async createStaff(input: CreateStaffDto, actor: PanelPrincipal) {
    const roleCode = input.roleCode;
    if (!ROLE_PERMISSIONS[roleCode]) throw new BadRequestException('Unsupported staff role.');
    await this.assertZoneAccess(actor, input.zoneId);
    if (!await this.zones.exists({ _id: input.zoneId, isActive: true })) throw new NotFoundException('Active zone not found.');
    const isZoneManager = roleCode === 'zone_manager';
    const isBranchRole = roleCode !== 'zone_manager';
    if (isZoneManager && !actor.roles.includes(PlatformRole.PLATFORM_ADMIN)) throw new ForbiddenException('Only the platform administrator can appoint a zone manager.');
    if (isBranchRole && !input.branchId) throw new BadRequestException('A branch is required for this staff role.');
    if (!isBranchRole && input.branchId) throw new BadRequestException('A zone manager cannot be assigned to a branch.');
    let branch: any = null;
    if (input.branchId) {
      branch = await this.branches.findOne({ _id: input.branchId, zoneId: input.zoneId, isActive: true }).lean().exec();
      if (!branch) throw new BadRequestException('The branch does not belong to the selected active zone.');
      const hasZoneManagerScope = actor.assignments.some(item => item.roleCode === 'zone_manager' && item.zoneId === input.zoneId);
      const hasBranchManagerScope = actor.assignments.some(item => item.roleCode === 'branch_manager' && item.branchId === input.branchId);
      if (roleCode === 'branch_manager' && !this.isGlobal(actor) && !hasZoneManagerScope) {
        throw new ForbiddenException('Only the zone manager can appoint a branch manager.');
      }
      if (['sales','warehouse','finance','branch_staff'].includes(roleCode) && !this.isGlobal(actor) && !hasBranchManagerScope) {
        throw new ForbiddenException('Only the manager of this branch can create its operational staff.');
      }
      if (roleCode === 'branch_manager' && !this.isGlobal(actor) && !actor.assignments.some(item => item.roleCode === 'zone_manager' && item.zoneId === input.zoneId)) {
        throw new ForbiddenException('Only the zone manager can appoint a branch manager.');
      }
      if (['sales','warehouse','finance','branch_staff'].includes(roleCode) && !this.isGlobal(actor) && !actor.assignments.some(item => item.roleCode === 'zone_manager' && item.zoneId === input.zoneId) && !actor.assignments.some(item => item.roleCode === 'branch_manager' && item.branchId === input.branchId)) {
        throw new ForbiddenException('Only the branch manager can add staff to this branch.');
      }
    }
    const rolePermissions = ROLE_PERMISSIONS[roleCode];
    const requestedPermissions = input.permissions ?? rolePermissions;
    if (requestedPermissions.some(permission => !rolePermissions.includes(permission))) throw new BadRequestException('Requested permissions exceed the selected role permission set.');
    const knownPermissions = await this.permissions.countDocuments({ code: { $in: requestedPermissions }, isActive: true }).exec();
    if (knownPermissions !== [...new Set(requestedPermissions)].length) throw new BadRequestException('One or more permissions are unknown or inactive.');
    const email = input.email.trim().toLowerCase();
    const username = input.username.trim().toLowerCase();
    if (await this.users.exists({ $or: [{ email }, { username }, ...(input.phone ? [{ phone: input.phone }] : [])] })) throw new ConflictException('Email, username or phone already exists.');
    const passwordHash = await this.hasher.hash(input.password);
    const platformRole = PLATFORM_ROLE[roleCode];
    const user = await this.users.create({ email, username, passwordHash, firstName: input.firstName, lastName: input.lastName, phone: input.phone, roles: [platformRole], access: [], isActive: true });
    try {
      const assignment = await this.assignments.create({ userId: user._id, zoneId: new Types.ObjectId(input.zoneId), branchId: branch?._id ?? null, roleCode, permissions: [...new Set(requestedPermissions)], status: 'active', assignedBy: new Types.ObjectId(actor.userId), effectiveFrom: new Date() });
      if (isZoneManager) {
        const previous = await this.assignments.find({ zoneId: new Types.ObjectId(input.zoneId), roleCode: 'zone_manager', status: 'active', _id: { $ne: assignment._id } }).select('userId').lean().exec();
        await this.assignments.updateMany({ zoneId: new Types.ObjectId(input.zoneId), roleCode: 'zone_manager', status: 'active', _id: { $ne: assignment._id } }, { $set: { status: 'inactive', effectiveUntil: new Date() } }).exec();
        for (const oldUserId of [...new Set(previous.map(item => String(item.userId)))]) await this.syncUserRoles(oldUserId);
        await this.zones.updateOne({ _id: input.zoneId }, { $set: { managerUserId: user._id } }).exec();
      }
      if (roleCode === 'branch_manager' && branch) {
        const previous = await this.assignments.find({ branchId: branch._id, roleCode: 'branch_manager', status: 'active', _id: { $ne: assignment._id } }).select('userId').lean().exec();
        await this.assignments.updateMany({ branchId: branch._id, roleCode: 'branch_manager', status: 'active', _id: { $ne: assignment._id } }, { $set: { status: 'inactive', effectiveUntil: new Date() } }).exec();
        for (const oldUserId of [...new Set(previous.map(item => String(item.userId)))]) await this.syncUserRoles(oldUserId);
        await this.branches.updateOne({ _id: branch._id }, { $set: { managerUserId: user._id } }).exec();
      }
      return { user: { id: String(user._id), email: user.email, username: user.username, firstName: user.firstName, lastName: user.lastName, phone: user.phone, roles: user.roles }, assignment };
    } catch (error) {
      await this.assignments.deleteMany({ userId: user._id }).exec();
      await this.users.deleteOne({ _id: user._id }).exec();
      throw error;
    }
  }
  async updateStaff(assignmentId: string, input: UpdateStaffDto, actor: PanelPrincipal) {
    const assignment = await this.assignments.findById(assignmentId).exec();
    if (!assignment) throw new NotFoundException('Staff assignment not found.');
    await this.assertZoneAccess(actor, String(assignment.zoneId));
    if (assignment.branchId) await this.assertBranchAccess(actor, String(assignment.branchId));
    if (!this.isGlobal(actor) && assignment.roleCode === 'zone_manager') throw new ForbiddenException('Only the platform administrator can manage a zone manager.');
    if (!this.isGlobal(actor) && assignment.roleCode === 'branch_manager' && !actor.assignments.some(item => item.roleCode === 'zone_manager' && item.zoneId === String(assignment.zoneId))) throw new ForbiddenException('Only the zone manager can manage a branch manager.');
    if (!this.isGlobal(actor) && !['zone_manager','branch_manager'].includes(assignment.roleCode) && !actor.assignments.some(item => item.roleCode === 'branch_manager' && item.branchId === String(assignment.branchId))) throw new ForbiddenException('Only the manager of this branch can manage its operational staff.');
    if (input.isActive === true) {
      if (!await this.zones.exists({ _id: assignment.zoneId, isActive: true })) throw new ConflictException('Reactivate the zone before reactivating its staff assignments.');
      if (assignment.branchId && !await this.branches.exists({ _id: assignment.branchId, isActive: true })) throw new ConflictException('Reactivate the branch before reactivating its staff assignments.');
    }
    if (input.permissions) {
      const allowed = ROLE_PERMISSIONS[assignment.roleCode] ?? [];
      if (input.permissions.some(permission => !allowed.includes(permission))) throw new BadRequestException('Requested permissions exceed the role permission set.');
      const count = await this.permissions.countDocuments({ code: { $in: input.permissions }, isActive: true }).exec();
      if (count !== [...new Set(input.permissions)].length) throw new BadRequestException('One or more permissions are unknown or inactive.');
    }
    if (input.isActive === true) {
      await this.assignments.updateMany({ userId: assignment.userId, status: 'active', _id: { $ne: assignment._id } }, { $set: { status: 'inactive', effectiveUntil: new Date(), updatedBy: new Types.ObjectId(actor.userId) } }).exec();
      if (assignment.roleCode === 'zone_manager') {
        const previous = await this.assignments.find({ zoneId: assignment.zoneId, roleCode: 'zone_manager', status: 'active', _id: { $ne: assignment._id } }).select('userId').lean().exec();
        await this.assignments.updateMany({ zoneId: assignment.zoneId, roleCode: 'zone_manager', status: 'active', _id: { $ne: assignment._id } }, { $set: { status: 'inactive', effectiveUntil: new Date(), updatedBy: new Types.ObjectId(actor.userId) } }).exec();
        for (const userId of [...new Set(previous.map(item => String(item.userId)))]) await this.syncUserRoles(userId);
        await this.zones.updateOne({ _id: assignment.zoneId }, { $set: { managerUserId: assignment.userId } }).exec();
      }
      if (assignment.roleCode === 'branch_manager' && assignment.branchId) {
        const previous = await this.assignments.find({ branchId: assignment.branchId, roleCode: 'branch_manager', status: 'active', _id: { $ne: assignment._id } }).select('userId').lean().exec();
        await this.assignments.updateMany({ branchId: assignment.branchId, roleCode: 'branch_manager', status: 'active', _id: { $ne: assignment._id } }, { $set: { status: 'inactive', effectiveUntil: new Date(), updatedBy: new Types.ObjectId(actor.userId) } }).exec();
        for (const userId of [...new Set(previous.map(item => String(item.userId)))]) await this.syncUserRoles(userId);
        await this.branches.updateOne({ _id: assignment.branchId }, { $set: { managerUserId: assignment.userId } }).exec();
      }
    }
    assignment.set({ updatedBy: new Types.ObjectId(actor.userId), ...(input.permissions ? { permissions: [...new Set(input.permissions)] } : {}), ...(input.isActive !== undefined ? { status: input.isActive ? 'active' : 'inactive', effectiveFrom: input.isActive ? new Date() : assignment.effectiveFrom, effectiveUntil: input.isActive ? null : new Date() } : {}) });
    await assignment.save();
    if (input.isActive === false && assignment.roleCode === 'zone_manager') await this.zones.updateOne({ _id: assignment.zoneId, managerUserId: assignment.userId }, { $set: { managerUserId: null } }).exec();
    if (input.isActive === false && assignment.roleCode === 'branch_manager' && assignment.branchId) await this.branches.updateOne({ _id: assignment.branchId, managerUserId: assignment.userId }, { $set: { managerUserId: null } }).exec();
    await this.syncUserRoles(String(assignment.userId), input.isActive === true);
    return assignment.toObject();
  }
  private async syncUserRoles(userId: string, reactivate = false) {
    const active = await this.assignments.find({ userId, status: 'active' }).select('roleCode').lean().exec();
    const roles = [...new Set(active.map(item => PLATFORM_ROLE[item.roleCode]).filter((role): role is PlatformRole => Boolean(role)))];
    const user = await this.users.findById(userId).select('roles').exec();
    if (!user) return;
    const retained = user.roles.filter(role => GLOBAL_ROLES.includes(role));
    user.roles = [...new Set([...retained, ...roles])];
    if (!roles.length && !retained.length) user.isActive = false;
    else if (reactivate) user.isActive = true;
    await user.save();
  }
}

