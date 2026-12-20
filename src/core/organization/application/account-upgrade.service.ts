import { normalizeVehicleType } from '../../logistics/domain/dispatch-planner';
import { ProvinceRecord, CityRecord } from '../../geography/infrastructure/persistence/geography.schema';
import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { randomBytes } from 'node:crypto';
import { AccountUpgradeRequestRecord } from '../infrastructure/persistence/account-upgrade.schema';
import { OrganizationRecord, OrganizationMembershipRecord, OrganizationReviewRecord, TenantRegistryRecord } from '../infrastructure/persistence/organization.schema';
import { CustomerRoleRecord, RoleRecord } from '../../identity/infrastructure/persistence/iam.schema';
import { CapabilityGrantRecord, MemberAccountRecord } from '../../identity/infrastructure/persistence/member-identity.schema';
import { MembershipStatus, OrganizationMemberRole, OrganizationStatus, OrganizationType } from '../domain/organization-status';
import { AccountUpgradeDocumentStorage, UploadedEvidenceFile } from './account-upgrade-document.storage';
import { CategoryRecord } from '../../catalog/infrastructure/persistence/catalog.schema';
import { BusinessTenantProvisioningService } from './business-tenant-provisioning.service';

type UpgradeInput = {
  requestedRoles: string[];
  organizationName: string;
  organizationType?: string;
  requestedBusinessCode?: string;
  nationalId?: string;
  provinceCode?: string;
  cityCode?: string;
  address?: string;
  activityDescription: string;
  details: Record<string, unknown>;
  documentIds?: string[];
  amendsRequestId?: string;
  applicantNote?: string;
};

const roleDefinitions: Record<string, { name: string; scopes: string[] }> = {
  dehaat_workspace: { name: 'عضو پنل دهات', scopes: ['self'] },
  producer: { name: 'تولیدکننده', scopes: ['self', 'business', 'province', 'county', 'city', 'village'] },
  business_owner: { name: 'مالک کسب‌وکار', scopes: ['self', 'business'] },
  service_provider: { name: 'ارائه‌دهنده خدمات', scopes: ['self', 'business', 'province', 'county', 'city', 'village'] },
  driver: { name: 'راننده', scopes: ['self', 'business', 'province', 'county', 'city'] },
  inspector: { name: 'ناظر و بازرس', scopes: ['province', 'county', 'city', 'village', 'resource'] },
};

const roleDocumentTypes: Record<string, string[]> = {
  driver: ['vehicle_card_front', 'vehicle_card_back', 'driver_license_front', 'driver_license_back', 'vehicle_insurance', 'vehicle_technical_inspection', 'vehicle_ownership', 'other_supporting_document'],
  producer: ['land_ownership', 'land_lease', 'farm_permit', 'site_photo', 'production_certificate', 'other_supporting_document'],
  inspector: ['national_id_front', 'national_id_back', 'education_certificate', 'professional_license', 'course_certificate', 'other_supporting_document'],
  service_provider: ['resume', 'course_certificate', 'education_certificate', 'professional_license', 'work_sample', 'other_supporting_document'],
  business_owner: ['national_id_front', 'national_id_back', 'representative_identity', 'company_registration', 'latest_gazette', 'business_license', 'tax_certificate', 'premises_evidence', 'other_supporting_document'],
};

const requiredDocuments: Record<string, string[]> = {
  driver: ['vehicle_card_front', 'vehicle_card_back', 'driver_license_front', 'driver_license_back', 'vehicle_insurance'],
  producer: ['site_photo'],
  inspector: ['national_id_front', 'national_id_back', 'education_certificate'],
  service_provider: ['resume'],
  business_owner: ['representative_identity'],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
function textField(value: unknown, min = 1, max = 300): value is string {
  return typeof value === 'string' && value.trim().length >= min && value.trim().length <= max;
}
function numberField(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}
function stringArray(value: unknown, min = 1, max = 100): value is string[] {
  return Array.isArray(value) && value.length >= min && value.length <= max &&
    value.every(item => typeof item === 'string' && item.trim().length > 0 && item.length <= 100);
}
function validIranianNationalCode(value: string): boolean {
  if (!/^\\d{10}$/.test(value) || /^([0-9])\\1{9}$/.test(value)) return false;
  const sum = value.slice(0, 9).split('').reduce((total, digit, index) => total + Number(digit) * (10 - index), 0);
  const remainder = sum % 11;
  const expected = remainder < 2 ? remainder : 11 - remainder;
  return Number(value[9]) === expected;
}
function isValidFutureDate(value: unknown): boolean {
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) return false;
  const date = new Date(value);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return date >= today;
}
function assertOnlyKeys(details: Record<string, unknown>, allowed: string[]) {
  const unknown = Object.keys(details).filter(key => !allowed.includes(key));
  if (unknown.length) throw new BadRequestException('فیلدهای نامعتبر در پرونده وجود دارد: ' + unknown.join('، '));
}

function buildBusinessAddresses(
  organization: { provinceCode?: string; cityCode?: string; address?: string },
  details: Record<string, unknown>,
) {
  if (!numberField(details.officeLatitude, -90, 90) || !numberField(details.officeLongitude, -180, 180)) return [];
  const office = {
    type: 'headquarters' as const,
    ...(organization.provinceCode ? { provinceCode: organization.provinceCode } : {}),
    ...(organization.cityCode ? { cityCode: organization.cityCode } : {}),
    ...(organization.address ? { address: organization.address } : {}),
    latitude: details.officeLatitude,
    longitude: details.officeLongitude,
    isPrimary: true,
  };
  const warehouse = details.warehouseSameAsOffice === true
    ? { ...office, type: 'warehouse' as const, isPrimary: false }
    : {
        type: 'warehouse' as const,
        provinceCode: String(details.warehouseProvinceCode),
        cityCode: String(details.warehouseCityCode),
        address: String(details.warehouseAddress),
        latitude: Number(details.warehouseLatitude),
        longitude: Number(details.warehouseLongitude),
        isPrimary: false,
      };
  return [office, warehouse];
}

function validateRoleDetails(role: string, value: unknown): Record<string, unknown> {
  if (!isRecord(value)) throw new BadRequestException('اطلاعات اختصاصی خدمت باید تکمیل شود.');
  const d = value;
  if (role === 'driver') {
    assertOnlyKeys(d, ['latitude','longitude','vehicleType','vehicleMake','vehicleModel','manufactureYear','plateNumber','chassisNumber','engineNumber','capacityKg','cargoVolumeM3','refrigerated','insulated','minTemperatureC','maxTemperatureC','driverLicenseNumber','driverLicenseExpiresAt','insuranceExpiresAt','technicalInspectionExpiresAt','serviceProvinceCodes','serviceCityCodes','notes']);
    const year = new Date().getFullYear() + 1;
    const vehicleType = normalizeVehicleType(d.vehicleType);
    if (!vehicleType) throw new BadRequestException('نوع دقیق وسیله نقلیه را از فهرست مجاز حمل انتخاب کنید.');
    if (!numberField(d.manufactureYear, 1950, year) || !Number.isInteger(d.manufactureYear)) throw new BadRequestException('سال ساخت خودرو معتبر نیست.');
    if (!textField(d.plateNumber, 5, 24) || !textField(d.driverLicenseNumber, 5, 40)) throw new BadRequestException('شماره پلاک و شماره گواهینامه الزامی است.');
    if (!numberField(d.capacityKg, 1, 100000) || !numberField(d.cargoVolumeM3, 0.1, 500)) throw new BadRequestException('ظرفیت وزنی و حجم فضای بار باید به‌درستی وارد شود.');
    if (typeof d.refrigerated !== 'boolean' || typeof d.insulated !== 'boolean') throw new BadRequestException('وضعیت یخچال‌دار و عایق‌دار بودن خودرو مشخص شود.');
    if (!isValidFutureDate(d.driverLicenseExpiresAt)) throw new BadRequestException('گواهینامه باید تاریخ اعتبار معتبر و منقضی‌نشده داشته باشد.');
    if (!isValidFutureDate(d.insuranceExpiresAt)) throw new BadRequestException('تاریخ اعتبار بیمه شخص ثالث باید معتبر و منقضی‌نشده باشد.');
    if (d.technicalInspectionExpiresAt && !isValidFutureDate(d.technicalInspectionExpiresAt)) throw new BadRequestException('تاریخ اعتبار معاینه فنی معتبر نیست.');
    if (d.refrigerated && (!numberField(d.minTemperatureC, -40, 20) || !numberField(d.maxTemperatureC, -20, 30) || Number(d.minTemperatureC) > Number(d.maxTemperatureC))) {
      throw new BadRequestException('بازه دمایی خودروی یخچال‌دار معتبر نیست.');
    }
    if (!stringArray(d.serviceProvinceCodes, 1, 31)) throw new BadRequestException('حداقل یک استان محل فعالیت انتخاب کنید.');
    return { ...d, vehicleType };
  }
  if (role === 'producer') {
    assertOnlyKeys(d, ['producerKind','productCategoryCodes','sites','annualCapacity','capacityUnitCode','productionMethods','harvestMonths','certificationNotes']);
    if (!['farm','orchard','livestock','poultry','aquaculture','greenhouse','processing','cooperative','other'].includes(String(d.producerKind))) throw new BadRequestException('نوع تولیدکننده معتبر نیست.');
    if (!stringArray(d.productCategoryCodes, 1, 100)) throw new BadRequestException('حداقل یک دسته محصول قابل عرضه انتخاب کنید.');
    if (!Array.isArray(d.sites) || d.sites.length < 1 || d.sites.length > 50) throw new BadRequestException('حداقل یک محل تولید باید ثبت شود.');
    for (const site of d.sites) {
      if (!isRecord(site) || !textField(site.name, 2, 120) || !textField(site.provinceCode, 1, 10) ||
        !textField(site.cityCode, 1, 10) || !numberField(site.latitude, -90, 90) ||
        !numberField(site.longitude, -180, 180) || !numberField(site.areaHectares, 0.01, 10000000)) {
        throw new BadRequestException('نام، استان، شهر، مختصات و مساحت هر باغ یا محل تولید الزامی است.');
      }
    }
    if (d.annualCapacity !== undefined && !numberField(d.annualCapacity, 0, 1000000000)) throw new BadRequestException('ظرفیت سالانه معتبر نیست.');
    if (d.productionMethods !== undefined && !stringArray(d.productionMethods, 0, 30)) throw new BadRequestException('روش تولید معتبر نیست.');
    if (d.harvestMonths !== undefined && (!Array.isArray(d.harvestMonths) || d.harvestMonths.some(m => !Number.isInteger(m) || Number(m) < 1 || Number(m) > 12))) throw new BadRequestException('ماه‌های برداشت معتبر نیستند.');
    return d;
  }
  if (role === 'inspector') {
    assertOnlyKeys(d, ['nationalId','birthDate','educationLevel','fieldOfStudy','experienceYears','specialties','professionalLicenseNumber','licenseIssuer','licenseExpiresAt','serviceProvinceCodes','serviceCityCodes','employmentHistory']);
    if (typeof d.nationalId !== 'string' || !/^\d{10}$/.test(d.nationalId)) throw new BadRequestException('کد ملی باید ۱۰ رقم باشد.');
    if (typeof d.birthDate !== 'string' || Number.isNaN(Date.parse(d.birthDate))) throw new BadRequestException('تاریخ تولد معتبر نیست.');
    if (!['diploma','associate','bachelor','master','doctorate','other'].includes(String(d.educationLevel))) throw new BadRequestException('مقطع تحصیلی معتبر نیست.');
    if (!textField(d.fieldOfStudy, 2, 120) || !numberField(d.experienceYears, 0, 60)) throw new BadRequestException('رشته تحصیلی و سابقه کاری الزامی است.');
    if (!stringArray(d.specialties, 1, 30) || !stringArray(d.serviceProvinceCodes, 1, 31)) throw new BadRequestException('حوزه‌های صلاحیت و استان‌های قابل پوشش الزامی است.');
    return d;
  }
  if (role === 'service_provider') {
    assertOnlyKeys(d, ['serviceCategoryCodes','resumeSummary','yearsExperience','skills','serviceProvinceCodes','serviceCityCodes','projects','education','certifications']);
    if (!stringArray(d.serviceCategoryCodes, 1, 50)) throw new BadRequestException('حداقل یک حوزه تخصصی خدمات انتخاب کنید.');
    if (!textField(d.resumeSummary, 30, 5000) || !numberField(d.yearsExperience, 0, 60)) throw new BadRequestException('خلاصه رزومه و سابقه کاری الزامی است.');
    if (!stringArray(d.skills, 1, 50) || !stringArray(d.serviceProvinceCodes, 1, 31)) throw new BadRequestException('مهارت‌ها و محدوده جغرافیایی خدمات الزامی است.');
    return d;
  }
  if (role === 'business_owner') {
    assertOnlyKeys(d, ['legalName','organizationType','nationalId','registrationNumber','registrationDate','economicCode','officeLatitude','officeLongitude','warehouseSameAsOffice','warehouseProvinceCode','warehouseCityCode','warehouseAddress','warehouseLatitude','warehouseLongitude','representativeName','representativeNationalId','productCategoryCodes','productCodes','annualSupplyCapacity','capacityUnitCode','branchCount','serviceProvinceCodes','website']);
    if (!textField(d.legalName, 2, 160)) throw new BadRequestException('نام رسمی مجموعه الزامی است.');
    if (!['company','sole_proprietor','cooperative'].includes(String(d.organizationType))) throw new BadRequestException('نوع شخصیت کسب‌وکار معتبر نیست.');
    if (typeof d.nationalId !== 'string' || !/^\d{10,11}$/.test(d.nationalId)) throw new BadRequestException('شناسه ملی یا کد ملی صاحب کسب‌وکار باید معتبر باشد.');
    if (!textField(d.representativeName, 2, 120) || !stringArray(d.productCategoryCodes, 1, 100)) throw new BadRequestException('نام نماینده و دسته‌بندی محصولات قابل عرضه الزامی است.');
    if (d.organizationType !== 'sole_proprietor' && !textField(d.registrationNumber, 2, 32)) throw new BadRequestException('شماره ثبت شرکت یا تعاونی الزامی است.');
    if (d.annualSupplyCapacity !== undefined && !numberField(d.annualSupplyCapacity, 0, 1000000000)) throw new BadRequestException('ظرفیت تأمین سالانه معتبر نیست.');
    if (!numberField(d.officeLatitude, -90, 90) || !numberField(d.officeLongitude, -180, 180)) throw new BadRequestException('انتخاب نقطه دقیق دفتر کسب‌وکار روی نقشه الزامی است.');
    if (typeof d.warehouseSameAsOffice !== 'boolean') throw new BadRequestException('محل انبار بارگیری را مشخص کنید.');
    if (d.warehouseSameAsOffice === false && (
      !textField(d.warehouseProvinceCode, 1, 10) || !textField(d.warehouseCityCode, 1, 10) ||
      !textField(d.warehouseAddress, 5, 500) || !numberField(d.warehouseLatitude, -90, 90) ||
      !numberField(d.warehouseLongitude, -180, 180)
    )) throw new BadRequestException('برای انبار متفاوت، استان، شهر، نشانی و نقطه دقیق روی نقشه الزامی است.');
    return d;
  }
  throw new BadRequestException('نوع خدمت معتبر نیست.');
}

@Injectable()
export class AccountUpgradeService {
  constructor(
    @InjectModel(ProvinceRecord.name) private readonly provinces: Model<ProvinceRecord>,
    @InjectModel(CityRecord.name) private readonly cities: Model<CityRecord>,
    @InjectModel(AccountUpgradeRequestRecord.name) private readonly requests: Model<AccountUpgradeRequestRecord>,
    @InjectModel(OrganizationRecord.name) private readonly organizations: Model<OrganizationRecord>,
    @InjectModel(OrganizationMembershipRecord.name) private readonly memberships: Model<OrganizationMembershipRecord>,
    @InjectModel(OrganizationReviewRecord.name) private readonly organizationReviews: Model<OrganizationReviewRecord>,
    @InjectModel(RoleRecord.name) private readonly roles: Model<RoleRecord>,
    @InjectModel(CustomerRoleRecord.name) private readonly assignments: Model<CustomerRoleRecord>,
    @InjectModel(CapabilityGrantRecord.name) private readonly capabilityGrants: Model<CapabilityGrantRecord>,
    @InjectModel(MemberAccountRecord.name) private readonly members: Model<MemberAccountRecord>,
    @InjectModel(CategoryRecord.name) private readonly categories: Model<CategoryRecord>,
    @InjectModel(TenantRegistryRecord.name) private readonly tenants: Model<TenantRegistryRecord>,
    private readonly evidence: AccountUpgradeDocumentStorage,
    private readonly businessTenantProvisioning: BusinessTenantProvisioningService,
  ) {}

  async getAvailableProductCategories() {
    return this.categories.find({ archivedAt: null, isActive: true })
      .select('_id code name parentId level')
      .sort({ level: 1, sortOrder: 1, name: 1 }).lean().exec();
  }

  async checkBusinessCodeAvailability(rawCode: string, organizationId?: string) {
    const code = String(rawCode ?? '').trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(code)) throw new BadRequestException('کد کسب‌وکار باید دقیقاً چهار حرف انگلیسی باشد.');
    if (organizationId && !Types.ObjectId.isValid(organizationId)) throw new BadRequestException('شناسه سازمان برای بررسی کد معتبر نیست.');
    const databaseAlias = 'dehaat_' + code.toLowerCase();
    const tenantKey = 'dehaat-' + code.toLowerCase();
    const [organizations, tenants] = await Promise.all([
      this.organizations.find({ $or: [{ code: code.toLowerCase() }, { slug: tenantKey }] }).select('_id').lean().exec(),
      this.tenants.find({ $or: [{ databaseAlias }, { tenantKey }] }).select('organizationId').lean().exec(),
    ]);
    const sameOrganization = (id: any) => Boolean(organizationId && id && String(id) === organizationId);
    const available = organizations.every(item => sameOrganization(item._id)) &&
      tenants.every(item => sameOrganization(item.organizationId));
    return { code, available };
  }

  async uploadEvidence(memberId: string, roleCode: string, documentType: string, file: UploadedEvidenceFile) {
    if (!roleDocumentTypes[roleCode] || !roleDocumentTypes[roleCode].includes(documentType)) {
      throw new BadRequestException('نوع مدرک با خدمت انتخاب‌شده مطابقت ندارد.');
    }
    return this.evidence.upload(memberId, roleCode, documentType, file);
  }

  getEvidence(id: string, ownerMemberId?: string) {
    return this.evidence.getDocument(id, ownerMemberId);
  }

  async getProducerAuthorization(memberId: string, organizationId: string) {
    if (!Types.ObjectId.isValid(memberId) || !Types.ObjectId.isValid(organizationId)) {
      throw new BadRequestException('شناسه عضو یا سازمان تولیدکننده معتبر نیست.');
    }
    const memberObjectId = new Types.ObjectId(memberId);
    const organizationObjectId = new Types.ObjectId(organizationId);
    const [membership, organization] = await Promise.all([
      this.memberships.findOne({
        userId: memberObjectId, organizationId: organizationObjectId,
        status: MembershipStatus.ACTIVE,
        roles: { $in: [OrganizationMemberRole.OWNER, OrganizationMemberRole.ADMIN, OrganizationMemberRole.MANAGER] },
      }).lean().exec(),
      this.organizations.findOne({
        _id: organizationObjectId, type: OrganizationType.PRODUCER,
        status: OrganizationStatus.APPROVED, archivedAt: null,
      }).lean().exec(),
    ]);
    if (!membership || !organization) throw new ForbiddenException('عضویت فعال در سازمان تولیدکننده برای دریافت دسته‌بندی‌های مجاز الزامی است.');
    const filter = {
      memberId: memberObjectId,
      organizationId: organizationObjectId,
      requestedRoles: 'producer',
    };
    const [latestRequest, approvedRequest] = await Promise.all([
      this.requests.findOne(filter).sort({ version: -1, reviewedAt: -1, createdAt: -1 })
        .select('status version').lean().exec(),
      this.requests.findOne({ ...filter, status: 'approved' })
        .sort({ version: -1, reviewedAt: -1, createdAt: -1 }).lean().exec(),
    ]);
    if (!latestRequest) return { isProducer: false, approved: false, requestStatus: null, productCategoryCodes: [] };
    const codes = Array.isArray(approvedRequest?.details?.productCategoryCodes)
      ? [...new Set(approvedRequest.details.productCategoryCodes.map((code: unknown) => String(code).trim().toUpperCase()).filter(Boolean))]
      : [];
    const categoryRows = codes.length
      ? await this.categories.find({ code: { $in: codes }, archivedAt: null, isActive: true })
          .select('code name').lean().exec()
      : [];
    return {
      isProducer: true,
      approved: Boolean(approvedRequest && codes.length),
      requestStatus: latestRequest.status,
      requestId: approvedRequest ? String(approvedRequest._id) : null,
      version: approvedRequest?.version ?? null,
      productCategoryCodes: codes,
      productCategories: categoryRows.map(category => ({ code: category.code, name: category.name })),
    };
  }

  async getForCustomer(memberId: string, customerId: string) {
    const customerObjectId = new Types.ObjectId(customerId);
    const now = new Date();
    const [requests, assignments, organizations] = await Promise.all([
      this.requests.find({ customerId: customerObjectId }).sort({ createdAt: -1 }).limit(50).lean().exec(),
      this.assignments.find({
        customerId: customerObjectId,
        status: 'active',
        $and: [
          { $or: [{ validFrom: null }, { validFrom: { $exists: false } }, { validFrom: { $lte: now } }] },
          { $or: [{ validUntil: null }, { validUntil: { $exists: false } }, { validUntil: { $gt: now } }] },
        ],
      }).lean().exec(),
      this.organizations.find({ ownerUserId: new Types.ObjectId(memberId), archivedAt: null })
        .select('name code type status').sort({ createdAt: -1 }).lean().exec(),
    ]);
    const roleIds = assignments.map(item => item.roleId);
    const roleRecords = roleIds.length ? await this.roles.find({ _id: { $in: roleIds } }).select('code name').lean().exec() : [];
    const activeRoles = roleRecords.map(role => role.code);
    const latestRequest = requests[0] ?? null;
    const organizationsById = new Map(organizations.map(item => [String(item._id), item]));
    const requestsWithBusinessCodes = requests.map(request => ({
      ...request,
      assignedBusinessCode: request.organizationId
        ? String(organizationsById.get(String(request.organizationId))?.code ?? '').match(/^[a-z]{4}$/i)?.[0]?.toUpperCase() ?? null
        : null,
      organizationStatus: request.organizationId ? organizationsById.get(String(request.organizationId))?.status ?? null : null,
    }));
    return {
      requests: requestsWithBusinessCodes,
      latestRequest: requestsWithBusinessCodes[0] ?? null,
      activeRoles,
      organizations: organizations.map(item => ({
        id: String(item._id), name: item.name, code: item.code, type: item.type, status: item.status,
      })),
      workspaceAccess: activeRoles.includes('dehaat_workspace'),
    };
  }

  async submit(member: { id: string; phone?: string }, customerId: string, input: UpgradeInput) {
    if (!Types.ObjectId.isValid(member.id) || !Types.ObjectId.isValid(customerId)) {
      throw new BadRequestException('حساب مرکزی یا پروفایل مشتری معتبر نیست.');
    }
    const memberObjectId = new Types.ObjectId(member.id);
    const customerObjectId = new Types.ObjectId(customerId);
    const requestedRoles = [...new Set(input.requestedRoles)];
    if (requestedRoles.length !== 1 || requestedRoles.some(code => !roleDefinitions[code] || code === 'dehaat_workspace')) {
      throw new BadRequestException('هر درخواست باید فقط مربوط به یک خدمت باشد.');
    }
    const roleCode = requestedRoles[0];
    const details = validateRoleDetails(roleCode, input.details);
    if (roleCode === 'driver') {
      if (!numberField(details.latitude,-90,90) || !numberField(details.longitude,-180,180))
        throw new BadRequestException('نقطه دقیق محل فعالیت را روی نقشه انتخاب کنید.');
      if (!textField(input.provinceCode,1,10) || !textField(input.cityCode,1,10))
        throw new BadRequestException('استان و شهر محل فعالیت را انتخاب کنید.');
      const coverage = [...new Set(details.serviceProvinceCodes as string[])];
      const codes = [...new Set([input.provinceCode,...coverage])];
      const active = { $or:[{isActive:true},{isActive:{$exists:false}}] };
      const [count,city] = await Promise.all([
        this.provinces.countDocuments({code:{$in:codes},...active}).exec(),
        this.cities.exists({code:input.cityCode,provinceCode:input.provinceCode,...active}).exec(),
      ]);
      if (count!==codes.length || !city) throw new BadRequestException('استان، شهر یا محدوده حمل معتبر نیست.');
      details.serviceProvinceCodes = coverage;
    }
    if (roleCode === 'business_owner' && (
      !textField(input.provinceCode, 1, 10) || !textField(input.cityCode, 1, 10) || !textField(input.address, 5, 500)
    )) throw new BadRequestException('استان، شهر و نشانی کامل دفتر کسب‌وکار الزامی است.');
    if (roleCode === 'producer' || roleCode === 'business_owner') {
      const selectedCategoryCodes = [...new Set(details.productCategoryCodes as string[])];
      const validCategories = await this.categories.find({
        code: { $in: selectedCategoryCodes }, archivedAt: null, isActive: true,
      }).select('code').lean().exec();
      if (validCategories.length !== selectedCategoryCodes.length) {
        throw new BadRequestException('یکی از دسته‌بندی‌های انتخاب‌شده معتبر یا فعال نیست؛ فهرست را به‌روزرسانی کنید.');
      }
    }
    const documentIds = [...new Set(input.documentIds ?? [])];
    const documents = await this.evidence.assertOwnedFiles(member.id, roleCode, documentIds, roleDocumentTypes[roleCode]);
    const presentTypes = new Set(documents.map(document => document.documentType));
    const missingDocuments = requiredDocuments[roleCode].filter(type => !presentTypes.has(type));
    if (roleCode === 'producer' && !['land_ownership','land_lease','farm_permit'].some(type => presentTypes.has(type))) {
      throw new BadRequestException('برای احراز محل تولید، سند مالکیت، اجاره‌نامه یا مجوز بهره‌برداری بارگذاری کنید.');
    }
    if (roleCode === 'business_owner' && details.organizationType !== 'sole_proprietor' &&
      !presentTypes.has('company_registration') && !presentTypes.has('business_license')) {
      throw new BadRequestException('برای شرکت یا تعاونی، آگهی ثبت یا مجوز فعالیت بارگذاری کنید.');
    }
    if (missingDocuments.length) {
      throw new BadRequestException('مدارک الزامی بارگذاری نشده‌اند: ' + missingDocuments.join('، '));
    }

    let previous: any = null;
    if (input.amendsRequestId) {
      if (!Types.ObjectId.isValid(input.amendsRequestId)) throw new BadRequestException('شناسه پرونده قبلی معتبر نیست.');
      previous = await this.requests.findOne({
        _id: input.amendsRequestId, memberId: memberObjectId, customerId: customerObjectId,
        requestedRoles: roleCode, status: { $in: ['approved', 'changes_requested', 'rejected'] },
      }).lean().exec();
      if (!previous || (previous.status === 'rejected' && !previous.isAmendment)) throw new ConflictException('فقط پرونده تأییدشده یا در انتظار اصلاح همین خدمت قابل ویرایش است.');
      const latestVersion = await this.requests.findOne({
        memberId: memberObjectId, customerId: customerObjectId, requestedRoles: roleCode,
      }).sort({ createdAt: -1 }).select('_id').lean().exec();
      if (!latestVersion || String(latestVersion._id) !== String(previous._id)) throw new ConflictException('برای ویرایش باید آخرین نسخه پرونده را انتخاب کنید.');
    }

    const activeRoleKeys = [customerId + ':' + roleCode];
    const activeRequest = await this.requests.findOne({
      status: { $in: ['submitted', 'under_review'] },
      activeRoleKeys: { $in: activeRoleKeys },
    }).lean().exec();
    const legacyActiveRequest = await this.requests.findOne({
      activeRequestKey: customerId, activeRoleKeys: { $exists: false },
      status: { $in: ['submitted', 'under_review'] },
    }).select('requestedRoles').lean().exec();
    if (activeRequest || legacyActiveRequest?.requestedRoles.includes(roleCode)) {
      throw new ConflictException('برای این خدمت درخواست فعالی در حال بررسی دارید.');
    }

    const existingAssignments = await this.assignments.find({ customerId: customerObjectId, status: 'active' }).lean().exec();
    const existingRoleIds = existingAssignments.map(item => item.roleId);
    const existingRoles = existingRoleIds.length
      ? await this.roles.find({ _id: { $in: existingRoleIds } }).select('code').lean().exec()
      : [];
    const hasRole = existingRoles.some(item => item.code === roleCode);
    if (roleCode === 'business_owner' && !previous && !/^[A-Z]{4}$/.test(String(input.requestedBusinessCode ?? '').trim().toUpperCase())) {
      throw new BadRequestException('اختصار پیشنهادی کسب‌وکار باید دقیقاً چهار حرف انگلیسی باشد.');
    }
    if (hasRole && !previous) throw new ConflictException('این مجوز از قبل فعال است؛ برای تغییر اطلاعات از گزینه ویرایش پرونده استفاده کنید.');
    if (!hasRole && previous?.status === 'approved' && roleCode !== 'inspector') throw new ConflictException('مجوز این پرونده دیگر فعال نیست و قابل ویرایش نیست.');

    const producerSite = roleCode === 'producer' && Array.isArray(details.sites) && isRecord(details.sites[0])
      ? details.sites[0]
      : undefined;
    const producerLatitude = producerSite?.latitude;
    const producerLongitude = producerSite?.longitude;
    const createsOrganization = ['producer','business_owner'].includes(roleCode);
    const organizationType: OrganizationType = roleCode === 'producer'
      ? OrganizationType.PRODUCER
      : roleCode === 'business_owner'
        ? (String(details.organizationType) as OrganizationType)
        : OrganizationType.LOGISTICS_PROVIDER;
    const suffix = randomBytes(3).toString('hex');
    const code = ('dh' + member.id.slice(-8) + suffix).toLowerCase();
    const slug = ('dehaat-' + member.id.slice(-8) + '-' + suffix).toLowerCase();
    let organization: { _id: Types.ObjectId; code: string; name: string } | null = null;
    let organizationId: Types.ObjectId | null = previous?.organizationId ?? null;

    try {
      if (previous?.organizationId) {
        const existingOrganization = await this.organizations.findOne({
          _id: previous.organizationId, ownerUserId: memberObjectId, status: { $in: [OrganizationStatus.APPROVED, OrganizationStatus.DRAFT] },
        }).lean().exec();
        if (!existingOrganization) throw new ConflictException('سازمان مرتبط با پرونده قبلی دیگر فعال نیست.');
        organization = { _id: existingOrganization._id, code: existingOrganization.code, name: existingOrganization.name };
      } else if (createsOrganization) {
        organization = await this.organizations.create({
          name: input.organizationName.trim(), code, slug, type: organizationType,
          nationalId: (details.nationalId as string | undefined) ?? input.nationalId?.trim() ?? undefined,
          registrationNumber: (details.registrationNumber as string | undefined) ?? undefined,
          description: input.activityDescription.trim(),
          contact: { phone: member.phone },
          addresses: roleCode === 'business_owner'
            ? buildBusinessAddresses({ provinceCode: input.provinceCode, cityCode: input.cityCode, address: input.address?.trim() }, details)
            : [{
                type: 'headquarters',
                ...(input.provinceCode ? { provinceCode: input.provinceCode } : {}),
                ...(input.cityCode ? { cityCode: input.cityCode } : {}),
                ...(input.address?.trim() ? { address: input.address.trim() } : {}),
                ...(numberField(producerLatitude, -90, 90) ? { latitude: producerLatitude } : {}),
                ...(numberField(producerLongitude, -180, 180) ? { longitude: producerLongitude } : {}),
                isPrimary: true,
              }],
          ownerUserId: memberObjectId, status: OrganizationStatus.DRAFT, documents: [],
          createdBy: memberObjectId, updatedBy: memberObjectId,
        });
        organizationId = organization._id;
        await this.memberships.create({
          organizationId: organization._id, userId: memberObjectId,
          roles: [OrganizationMemberRole.OWNER], status: MembershipStatus.ACTIVE,
          acceptedAt: new Date(), isDefault: true, createdBy: memberObjectId,
        });
      }

      const request = await this.requests.create({
        memberId: memberObjectId, customerId: customerObjectId, requestedRoles,
        organization: {
          name: input.organizationName.trim(), type: organizationType,
          nationalId: (details.nationalId as string | undefined) ?? input.nationalId?.trim() ?? undefined,
          registrationNumber: (details.registrationNumber as string | undefined) ?? undefined,
          provinceCode: input.provinceCode, cityCode: input.cityCode,
          address: input.address?.trim() || undefined,
          requestedBusinessCode: roleCode === 'business_owner'
            ? (String(input.requestedBusinessCode ?? previous?.organization?.requestedBusinessCode ?? '').trim().toUpperCase() || undefined)
            : undefined,
        },
        details,
        documents,
        activityDescription: input.activityDescription.trim(),
        applicantNote: input.applicantNote?.trim() || undefined,
        organizationId, status: 'submitted',
        ...(previous ? { amendsRequestId: previous._id, version: Number(previous.version ?? 1) + 1, isAmendment: true } : { version: 1, isAmendment: false }),
        activeRoleKeys, submittedAt: new Date(),
      });
      await this.evidence.linkFiles(member.id, documentIds, String(request._id));
      return {
        request: {
          id: String(request._id), status: request.status, requestedRoles: request.requestedRoles,
          organization: request.organization, details: request.details, documents: request.documents,
          version: request.version, isAmendment: request.isAmendment, submittedAt: request.submittedAt,
        },
        organization: organization ? { id: String(organization._id), code: organization.code, name: organization.name } : null,
      };
    } catch (error: any) {
      if (organization?._id && !previous) {
        await this.memberships.deleteOne({ organizationId: organization._id, userId: memberObjectId }).exec();
        await this.organizations.deleteOne({ _id: organization._id, status: OrganizationStatus.DRAFT }).exec();
      }
      if (error?.code === 11000) throw new ConflictException('درخواست فعال یا شناسه سازمان تکراری است؛ دوباره تلاش کنید.');
      throw error;
    }
  }

  async listForReview(status = 'submitted') {
    const allowed = ['submitted', 'under_review', 'changes_requested', 'approved', 'rejected', 'all'];
    if (!allowed.includes(status)) throw new BadRequestException('وضعیت درخواست معتبر نیست.');
    const requests = await this.requests.find(status === 'all' ? {} : { status })
      .sort({ submittedAt: 1, createdAt: 1 }).limit(300).lean().exec();
    const memberIds = [...new Set(requests.map(request => String(request.memberId)))];
    const previousIds = [...new Set(requests.map(request => request.amendsRequestId ? String(request.amendsRequestId) : '').filter(Boolean))];
    const organizationIds = [...new Set(requests.map(request => request.organizationId ? String(request.organizationId) : '').filter(Boolean))];
    const [members, previousRequests, organizations, tenants] = await Promise.all([
      memberIds.length
        ? this.members.find({ _id: { $in: memberIds } }).select('_id name phone email').lean().exec()
        : Promise.resolve([]),
      previousIds.length
        ? this.requests.find({ _id: { $in: previousIds } }).select('details organization documents version status').lean().exec()
        : Promise.resolve([]),
      organizationIds.length
        ? this.organizations.find({ _id: { $in: organizationIds } }).select('_id code status').lean().exec()
        : Promise.resolve([]),
      organizationIds.length
        ? this.tenants.find({ organizationId: { $in: organizationIds } }).select('organizationId status databaseAlias').lean().exec()
        : Promise.resolve([]),
    ]);
    const applicants = new Map(members.map(member => [String(member._id), {
      name: member.name, phone: member.phone, email: member.email,
    }]));
    const previousById = new Map(previousRequests.map(previous => [String(previous._id), previous]));
    const organizationById = new Map(organizations.map(organization => [String(organization._id), organization]));
    const tenantByOrganizationId = new Map(tenants.map(tenant => [String(tenant.organizationId), tenant]));
    return requests.map(request => {
      const organization = request.organizationId ? organizationById.get(String(request.organizationId)) : null;
      const assignedCode = String(organization?.code ?? '').toUpperCase();
      return {
        ...request,
        assignedBusinessCode: /^[A-Z]{4}$/.test(assignedCode) ? assignedCode : null,
        organizationStatus: organization?.status ?? null,
        tenantStatus: request.organizationId ? tenantByOrganizationId.get(String(request.organizationId))?.status ?? null : null,
        databaseName: request.organizationId ? tenantByOrganizationId.get(String(request.organizationId))?.databaseAlias ?? null : null,
        applicant: applicants.get(String(request.memberId)) ?? null,
        previousVersion: request.amendsRequestId ? previousById.get(String(request.amendsRequestId)) ?? null : null,
      };
    });
  }

  private async ensureRole(code: string) {
    const definition = roleDefinitions[code];
    if (!definition) throw new BadRequestException('نقش درخواستی معتبر نیست.');
    return this.roles.findOneAndUpdate(
      { code },
      { $setOnInsert: { code, name: definition.name, description: 'نقش سیستمی دهات', isSystem: true, isActive: true, requiresApproval: true, allowedScopeTypes: definition.scopes } },
      { upsert: true, returnDocument: 'after' },
    ).exec();
  }

  private async grantRole(customerId: Types.ObjectId, roleCode: string, reviewerId: Types.ObjectId, now: Date) {
    const role = await this.ensureRole(roleCode);
    if (!role.isActive) throw new ForbiddenException('نقش موردنیاز غیرفعال است.');
    if (!role.allowedScopeTypes.includes('self')) return false;
    await this.assignments.findOneAndUpdate(
      { customerId, roleId: role._id, scopeType: 'self', scopeId: null },
      {
        $set: { status: 'active', assignedBy: reviewerId, approvedBy: reviewerId, approvedAt: now, validFrom: now, validUntil: null, revokedAt: null },
        $setOnInsert: { customerId, roleId: role._id, scopeType: 'self', scopeId: null },
      },
      { upsert: true, returnDocument: 'after', runValidators: true },
    ).exec();
    return true;
  }

  private async grantProductCapabilities(memberId: Types.ObjectId, organizationId: Types.ObjectId, reviewerId: Types.ObjectId, now: Date) {
    for (const capability of ['catalog.product.create', 'catalog.product.update', 'catalog.product.publish']) {
      await this.capabilityGrants.findOneAndUpdate(
        { subjectId: memberId, organizationId, capability, scopeType: 'organization', status: 'active' },
        {
          $setOnInsert: {
            subjectId: memberId, organizationId, capability, scopeType: 'organization',
            scopeId: String(organizationId), status: 'active', validFrom: now, validUntil: null,
            grantedBy: reviewerId, reason: 'تأیید پرونده صلاحیت فعالیت توسط مدیریت کل',
          },
        },
        { upsert: true, returnDocument: 'after', runValidators: true },
      ).exec();
    }
  }

  private async grantServiceCapabilities(
    memberId: Types.ObjectId,
    reviewerId: Types.ObjectId,
    now: Date,
    roleCode: 'service_provider' | 'driver' | 'inspector',
  ) {
    // Grant only the role-specific workspace entry and operations needed by the
    // approved role. The Service API still requires an approved provider profile
    // before assignments or public listings can be used.
    const roleAccessCapability = roleCode === 'driver'
      ? 'service.driver.access'
      : roleCode === 'inspector'
        ? 'service.inspection.access'
        : 'service.provider.access';
    const capabilities = [
      'service.workspace.access',
      roleAccessCapability,
      'service.profile.manage',
      'service.assignment.accept',
      'service.job.update',
      ...(roleCode === 'service_provider' ? ['service.listing.manage'] : []),
    ];
    for (const capability of capabilities) {
      await this.capabilityGrants.findOneAndUpdate(
        { subjectId: memberId, organizationId: null, capability, scopeType: 'global', status: 'active' },
        {
          $setOnInsert: {
            subjectId: memberId, organizationId: null, capability, scopeType: 'global',
            scopeId: null, status: 'active', validFrom: now, validUntil: null,
            grantedBy: reviewerId, reason: 'تأیید درخواست ' + roleCode + ' توسط مدیریت کل',
          },
        },
        { upsert: true, returnDocument: 'after', runValidators: true },
      ).exec();
    }
  }

  private async grantProducerServiceCapabilities(memberId: Types.ObjectId, organizationId: Types.ObjectId, reviewerId: Types.ObjectId, now: Date) {
    // Producers use the Service Panel for their organization-scoped production profile and listings.
    // Workspace entry is global; profile/listing mutations remain bound to the approved organization.
    for (const capability of ['service.workspace.access', 'service.producer.access']) {
      await this.capabilityGrants.findOneAndUpdate(
        { subjectId: memberId, organizationId: null, capability, scopeType: 'global', status: 'active' },
        {
          $setOnInsert: {
            subjectId: memberId, organizationId: null, capability, scopeType: 'global',
            scopeId: null, status: 'active', validFrom: now, validUntil: null,
            grantedBy: reviewerId, reason: 'تأیید پرونده تولیدکننده توسط مدیریت کل',
          },
        },
        { upsert: true, returnDocument: 'after', runValidators: true },
      ).exec();
    }

    for (const capability of ['service.profile.manage', 'service.listing.manage']) {
      await this.capabilityGrants.findOneAndUpdate(
        { subjectId: memberId, organizationId, capability, scopeType: 'organization', status: 'active' },
        {
          $setOnInsert: {
            subjectId: memberId, organizationId, capability, scopeType: 'organization',
            scopeId: String(organizationId), status: 'active', validFrom: now, validUntil: null,
            grantedBy: reviewerId, reason: 'تأیید پرونده تولیدکننده و سازمان مرتبط توسط مدیریت کل',
          },
        },
        { upsert: true, returnDocument: 'after', runValidators: true },
      ).exec();
    }
  }

  async review(requestId: string, reviewerId: string, decision: 'approved' | 'rejected' | 'changes_requested', reviewNote?: string, businessCode?: string) {
    if (!Types.ObjectId.isValid(requestId) || !Types.ObjectId.isValid(reviewerId)) {
      throw new BadRequestException('شناسه درخواست یا مدیر بررسی‌کننده معتبر نیست.');
    }
    if (decision !== 'approved' && !reviewNote?.trim()) {
      throw new BadRequestException('برای رد یا درخواست اصلاح، ذکر دلیل الزامی است.');
    }
    const reviewerObjectId = new Types.ObjectId(reviewerId);
    const request = await this.requests.findOneAndUpdate(
      { _id: requestId, status: 'submitted' },
      { $set: { status: 'under_review' } },
      { returnDocument: 'after' },
    ).exec();
    if (!request) throw new ConflictException('این درخواست قبلاً بررسی شده یا در صف بررسی نیست.');

    const now = new Date();
    const organizationId = request.organizationId ?? null;
    const deferredRoles: string[] = [];
    let finalReviewNote = reviewNote?.trim() || '';
    try {
      if (decision === 'approved') {
        if (request.requestedRoles.includes('driver') && !normalizeVehicleType(request.details?.vehicleType)) {
          throw new BadRequestException('نوع دقیق وسیله نقلیه قابل تطبیق نیست؛ پرونده را برای اصلاح به راننده بازگردانید.');
        }
        const isBusinessOwner = request.requestedRoles.includes('business_owner');
        if (isBusinessOwner && !organizationId) {
          throw new ConflictException('پرونده کسب‌وکار به سازمان معتبر متصل نیست.');
        }

        if (organizationId) {
          const currentOrganization = await this.organizations.findOne({
            _id: organizationId, ownerUserId: request.memberId,
            status: { $in: [OrganizationStatus.DRAFT, OrganizationStatus.APPROVED] },
          }).select('_id code status name ownerUserId contact').lean().exec();
          if (!currentOrganization) throw new ConflictException('سازمان مرتبط با پرونده در وضعیت قابل تأیید نیست.');

          let normalizedCode = String(currentOrganization.code ?? '').toUpperCase();
          const hasFourLetterCode = /^[A-Z]{4}$/.test(normalizedCode);
          const needsCodeAssignment = isBusinessOwner && currentOrganization.status === OrganizationStatus.DRAFT && !hasFourLetterCode;

          if (needsCodeAssignment) {
            normalizedCode = String(businessCode ?? '').trim().toUpperCase();
            if (!/^[A-Z]{4}$/.test(normalizedCode)) {
              throw new BadRequestException('برای تأیید کسب‌وکار، مدیر باید کد چهارحرفی انگلیسی را تعیین کند.');
            }
            const availability = await this.checkBusinessCodeAvailability(normalizedCode, String(organizationId));
            if (!availability.available) {
              throw new ConflictException('کد ' + normalizedCode + ' قبلاً به کسب‌وکار دیگری اختصاص یافته است.');
            }
            const reserved = await this.organizations.findOneAndUpdate(
              { _id: organizationId, ownerUserId: request.memberId, status: OrganizationStatus.DRAFT },
              { $set: {
                code: normalizedCode.toLowerCase(),
                slug: 'dehaat-' + normalizedCode.toLowerCase(),
                updatedBy: reviewerObjectId,
              } },
              { returnDocument: 'after' },
            ).exec();
            if (!reserved) throw new ConflictException('رزرو کد و به‌روزرسانی سازمان ناموفق بود.');
            await this.businessTenantProvisioning.ensureProvisioned(reserved, normalizedCode, reviewerObjectId);
          } else if (isBusinessOwner && hasFourLetterCode) {
            await this.businessTenantProvisioning.ensureProvisioned(currentOrganization as any, normalizedCode, reviewerObjectId);
          }

          const organization = await this.organizations.findOneAndUpdate(
            { _id: organizationId, ownerUserId: request.memberId, status: { $in: [OrganizationStatus.DRAFT, OrganizationStatus.APPROVED] } },
            { $set: {
              name: request.organization.name,
              type: request.organization.type as OrganizationType,
              nationalId: request.organization.nationalId,
              registrationNumber: request.organization.registrationNumber,
              description: request.activityDescription,
              ...(isBusinessOwner ? (() => {
                const addresses = buildBusinessAddresses(request.organization, request.details ?? {});
                return addresses.length ? { addresses } : {};
              })() : {}),
              status: OrganizationStatus.APPROVED,
              approvedAt: now,
              approvedBy: reviewerObjectId,
              updatedBy: reviewerObjectId,
            } },
            { returnDocument: 'after' },
          ).exec();
          if (!organization) throw new ConflictException('تأیید نهایی سازمان ناموفق بود.');

          await this.organizationReviews.create({
            organizationId, submittedBy: request.memberId, reviewerId: reviewerObjectId,
            decision: 'approved',
            reason: [reviewNote?.trim(), isBusinessOwner && hasFourLetterCode || needsCodeAssignment ? 'کد کسب‌وکار: ' + normalizedCode : ''].filter(Boolean).join('\n') || 'تأیید پرونده صلاحیت فعالیت',
            documentStorageKeys: request.documents.map(document => String(document.fileId)), occurredAt: now,
          });
          if (request.requestedRoles.some(code => ['producer', 'business_owner'].includes(code))) {
            await this.grantProductCapabilities(request.memberId, organizationId, reviewerObjectId, now);
          }
        }

        await this.grantRole(request.customerId, 'dehaat_workspace', reviewerObjectId, now);
        for (const roleCode of request.requestedRoles) {
          const granted = await this.grantRole(request.customerId, roleCode, reviewerObjectId, now);
          if (!granted) deferredRoles.push(roleCode);
        }
        if (request.requestedRoles.includes('producer')) {
          if (!organizationId) throw new ConflictException('پرونده تولیدکننده به سازمان معتبر متصل نیست.');
          await this.grantProducerServiceCapabilities(request.memberId, organizationId, reviewerObjectId, now);
        }
        for (const roleCode of request.requestedRoles.filter((code): code is 'service_provider' | 'driver' | 'inspector' =>
          ['service_provider', 'driver', 'inspector'].includes(code),
        )) {
          await this.grantServiceCapabilities(request.memberId, reviewerObjectId, now, roleCode);
        }
        if (deferredRoles.length) {
          const deferredLabels = deferredRoles.map(code => code === 'inspector' ? 'ناظر و بازرس' : code).join('، ');
          finalReviewNote = [finalReviewNote, 'تخصیص نقش ' + deferredLabels + ' پس از تعیین محدوده جغرافیایی در IAM انجام می‌شود.'].filter(Boolean).join('\n');
        }
      } else if (!request.isAmendment && organizationId && decision === 'rejected') {
        await this.organizations.findOneAndUpdate(
          { _id: organizationId, ownerUserId: request.memberId, status: OrganizationStatus.DRAFT },
          { $set: { status: OrganizationStatus.REJECTED, rejectedAt: now, rejectedBy: reviewerObjectId, rejectionReason: reviewNote!.trim(), updatedBy: reviewerObjectId } },
          { returnDocument: 'after' },
        ).exec();
        await this.organizationReviews.create({
          organizationId, submittedBy: request.memberId, reviewerId: reviewerObjectId,
          decision: 'rejected', reason: reviewNote!.trim(),
          documentStorageKeys: request.documents.map(document => String(document.fileId)), occurredAt: now,
        });
      }

      const documents = decision === 'approved'
        ? request.documents.map(document => ({
            fileId: document.fileId, documentType: document.documentType, fileName: document.fileName,
            mimeType: document.mimeType, size: document.size, sha256: document.sha256,
            uploadedAt: document.uploadedAt, verificationStatus: 'verified', verifiedAt: now, verifiedBy: reviewerObjectId,
            verificationNote: document.verificationNote,
          }))
        : request.documents;
      const reviewed = await this.requests.findOneAndUpdate(
        { _id: request._id, status: 'under_review' },
        {
          $set: {
            status: decision,
            reviewedBy: reviewerObjectId,
            reviewedAt: now,
            reviewNote: finalReviewNote || undefined,
            documents,
          },
          $unset: { activeRequestKey: 1, activeRoleKeys: 1 },
        },
        { returnDocument: 'after' },
      ).lean().exec();
      if (!reviewed) throw new ConflictException('ثبت نتیجه بررسی درخواست ناموفق بود.');
      return reviewed;
    } catch (error: any) {
      await this.requests.updateOne({ _id: request._id, status: 'under_review' }, { $set: { status: 'submitted' } }).exec();
      const duplicateKey = Object.keys(error?.keyPattern ?? {})[0];
      if (error?.code === 11000 && ['code', 'slug', 'tenantKey', 'databaseAlias'].includes(duplicateKey)) {
        throw new ConflictException('این کد کسب‌وکار هم‌زمان به سازمان دیگری اختصاص یافت؛ کد دیگری انتخاب کنید.');
      }
      throw error;
    }
  }
}

