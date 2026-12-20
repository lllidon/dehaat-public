import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, NotFoundException, Param, Post, Query, Req, UseGuards, UseInterceptors, UploadedFile } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Schema, Types } from 'mongoose';
import { IsMongoId, IsIn, IsString, Length, Matches, IsOptional, MaxLength } from 'class-validator';
import { CategoryRecord, ProductRecord, UnitRecord, CategoryAttributeDefinitionRecord } from '../../../catalog/infrastructure/persistence/catalog.schema';
import { ProductKind } from '../../../catalog/domain/catalog.enums';
import { validateCatalogProductAttributes } from '../../../catalog/domain/product-attribute-validation';
import { CreateProductDto } from '../../../catalog/presentation/http/dto/catalog-admin.dto';
import { MemberAccessGuard, MemberRequest } from '../../../identity/presentation/http/guards/member-access.guard';
import { PanelAccessGuard, PanelRequest } from '../../../identity/presentation/http/guards/panel-access.guard';
import { RequireRoles } from '../../../identity/presentation/http/decorators/require-roles.decorator';
import { RequireAccess } from '../../../identity/presentation/http/guards/require-access.decorator';
import { PlatformRole } from '../../../identity/domain/platform-role';
import { AccountUpgradeService } from '../../../organization/application/account-upgrade.service';
import { CapabilityGrantRecord } from '../../../identity/infrastructure/persistence/member-identity.schema';
import { FileInterceptor } from '@nestjs/platform-express';
import { MediaFileRecord } from '../../../media/infrastructure/persistence/media-file.schema';
import { MediaStorageService, UploadedMediaFile } from '../../../media/application/media-storage.service';

export const ProducerCatalogRequestSchema = new Schema({
  notificationProjectedAt: { type: Date, default: null, select: false },
  organizationId: { type: Schema.Types.ObjectId, required: true },
  subjectId: { type: Schema.Types.ObjectId, required: true },
  categoryId: { type: Schema.Types.ObjectId, required: true },
  proposal: { type: Schema.Types.Mixed, required: true },
  status: { type: String, enum: ['pending_review', 'approved', 'rejected'], default: 'pending_review', required: true },
  productId: { type: Schema.Types.ObjectId, default: null },
  reviewedBy: { type: Schema.Types.ObjectId, default: null },
  reviewedAt: { type: Date, default: null },
  reviewNote: { type: String, default: '' },
  publicationPending: { type: Boolean, default: false },
}, { collection: 'producer_catalog_requests', timestamps: true, strict: 'throw' });
ProducerCatalogRequestSchema.index({ notificationProjectedAt: 1, createdAt: 1 });
ProducerCatalogRequestSchema.index({ organizationId: 1, createdAt: -1 });
ProducerCatalogRequestSchema.index({ status: 1, createdAt: 1 });

class ProducerCategoryDto {
  @IsMongoId() parentId!: string;
  @IsString() @Length(1,160) name!: string;
  @IsString() @Length(1,180) @Matches(/^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u) slug!: string;
  @IsString() @Matches(/^[A-Z0-9][A-Z0-9_-]*$/) @Length(1,40) code!: string;
  @IsOptional() @IsString() @MaxLength(2048) imageUrl?: string;
}
class ProducerProductRequestDto extends CreateProductDto {}
class ReviewCatalogRequestDto {
  @IsIn(['approved','rejected']) decision!: 'approved'|'rejected';
  @IsOptional() @IsMongoId() productId?: string;
  @IsString() @Length(1,1000) note!: string;
}
function oid(id: string) {
  if (!Types.ObjectId.isValid(id)) throw new BadRequestException('شناسه معتبر نیست.');
  return new Types.ObjectId(id);
}
export function categoryInProducerScope(category: { code: string; ancestorIds?: unknown[] }, allowed: Set<string>, roots: Set<string>) {
  return allowed.has(String(category.code).toUpperCase()) || (category.ancestorIds ?? []).some(id => roots.has(String(id)));
}

@Controller('identity/member/producer-catalog/:organizationId')
@UseGuards(MemberAccessGuard)
export class MemberProducerCatalogRequestController {
  constructor(
    private readonly upgrades: AccountUpgradeService,
    @InjectModel(CategoryRecord.name) private readonly categories: Model<CategoryRecord>,
    @InjectModel('ProducerCatalogRequest') private readonly requests: Model<any>,
    @InjectModel(CapabilityGrantRecord.name) private readonly grants: Model<CapabilityGrantRecord>,
    @InjectModel(UnitRecord.name) private readonly units: Model<UnitRecord>,
    @InjectModel(CategoryAttributeDefinitionRecord.name) private readonly definitions: Model<CategoryAttributeDefinitionRecord>,
    private readonly storage: MediaStorageService,
    @InjectModel(MediaFileRecord.name) private readonly media: Model<MediaFileRecord>,
  ) {}
  private async scope(organizationId: string, req: MemberRequest) {
    const subjectId = req.member.sub;
    if (req.member.audience !== 'dehaat-service-api') throw new ForbiddenException('توکن سرویس تولیدکننده الزامی است.');
    const now = new Date();
    if (!await this.grants.exists({ subjectId: oid(subjectId), organizationId: null, scopeType: 'global', capability: 'service.producer.access', status: 'active', validFrom: { $lte: now }, $or: [{ validUntil: null }, { validUntil: { $gt: now } }] })) throw new ForbiddenException('مجوز تولیدکننده فعال نیست.');
    const auth = await this.upgrades.getProducerAuthorization(subjectId, organizationId);
    if (!auth.approved) throw new ForbiddenException('مجوز تولیدکنندگی فعال نیست.');
    const allowed = new Set(auth.productCategoryCodes);
    const roots = await this.categories.find({ code: { $in: [...allowed] }, level: 1, isActive: true, archivedAt: null }).select('_id').lean().exec();
    return { allowed, roots: new Set(roots.map(row => String(row._id))) };
  }
  @Get('categories')
  async listCategories(@Param('organizationId') organizationId: string, @Req() req: MemberRequest) {
    const { allowed, roots } = await this.scope(organizationId, req);
    return this.categories.find({ isActive: true, archivedAt: null, $or: [{ code: { $in: [...allowed] } }, { ancestorIds: { $in: [...roots].map(oid) } }] }).sort({ level: 1, name: 1 }).lean().exec();
  }
  @Post('categories')
  async createCategory(@Param('organizationId') organizationId: string, @Req() req: MemberRequest, @Body() input: ProducerCategoryDto) {
    const { roots } = await this.scope(organizationId, req);
    if (!input.name.trim()) throw new BadRequestException('نام دسته‌بندی الزامی است.');
    if (!roots.has(input.parentId)) throw new ForbiddenException('فقط زیر دسته ریشه مجاز قابل تعریف است.');
    const parent = await this.categories.findOne({ _id: oid(input.parentId), level: 1, isActive: true, archivedAt: null }).lean().exec();
    if (!parent) throw new NotFoundException('دسته‌بندی والد فعال نیست.');
    const actor = oid(req.member.sub);
    try {
      return await this.categories.create({ name: input.name, slug: input.slug, code: input.code, imageUrl: input.imageUrl, parentId: parent._id, ancestorIds: [parent._id], level: 2, qualityLevels: [], createdBy: actor, updatedBy: actor });
    } catch (error: any) {
      if (error?.code === 11000) throw new ConflictException('کد یا نامک دسته‌بندی قبلاً ثبت شده است.');
      throw error;
    }
  }
  @Get('product-requests')
  async list(@Param('organizationId') organizationId: string, @Req() req: MemberRequest) {
    await this.scope(organizationId, req);
    return this.requests.find({ organizationId: oid(organizationId) }).sort({ createdAt: -1 }).limit(200).lean().exec();
  }
  @Get('reference')
  async reference(@Param('organizationId') organizationId: string, @Req() req: MemberRequest) {
    const { roots, allowed } = await this.scope(organizationId, req);
    const children = await this.categories.find({ level: 2, isActive: true, archivedAt: null, code: { $in: [...allowed] } }).select('parentId').lean().exec();
    const rootIds = [...new Set([...roots, ...children.map(row => String(row.parentId)).filter(id => Types.ObjectId.isValid(id))])];
    const [units, definitions] = await Promise.all([
      this.units.find({ isActive: true }).sort({ nameFa: 1 }).lean().exec(),
      this.definitions.find({ categoryId: { $in: rootIds.map(oid) }, isActive: true, isVariantAxis: false }).sort({ sortOrder: 1 }).lean().exec(),
    ]);
    return { units, definitions };
  }

  @Post('images')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  async upload(@Param('organizationId') organizationId: string, @Req() req: MemberRequest, @UploadedFile() file: UploadedMediaFile) {
    await this.scope(organizationId, req);
    if (!file) throw new BadRequestException('تصویر انتخاب نشده است.');
    return this.storage.upload('product', file, req.member.sub);
  }

  @Post('product-requests')
  async submit(@Param('organizationId') organizationId: string, @Req() req: MemberRequest, @Body() input: ProducerProductRequestDto) {
    const { allowed, roots } = await this.scope(organizationId, req);
    const category = await this.categories.findOne({ _id: oid(input.categoryId), level: 2, isActive: true, archivedAt: null }).lean().exec();
    if (!category || !categoryInProducerScope(category, allowed, roots)) throw new ForbiddenException('دسته‌بندی محصول خارج از مجوز است.');
    if (!input.name.trim() || !input.imageUrl || !/^\/upload\/product\/[a-f0-9-]+\.(jpg|png|webp)$/i.test(input.imageUrl)) throw new BadRequestException('نام و تصویر بارگذاری‌شده محصول الزامی است.');
    if ((input.gallery ?? []).some(url => typeof url !== 'string' || !/^\/upload\/product\/[a-f0-9-]+\.(jpg|png|webp)$/i.test(url))) throw new BadRequestException('تصاویر گالری باید در دهات بارگذاری شوند.');
    if (!await this.units.exists({ code: input.baseUnitCode, isActive: true })) throw new BadRequestException('واحد محصول معتبر نیست.');
    const urls = [...new Set([input.imageUrl, ...(input.gallery ?? []), ...(input.thumbnailUrl ? [input.thumbnailUrl] : [])])];
    const owned = await this.media.countDocuments({ category: 'product', publicUrl: { $in: urls }, uploadedBy: oid(req.member.sub), isPublic: true }).exec();
    if (owned !== urls.length) throw new BadRequestException('همه تصاویر درخواست باید توسط همین عضو در دهات بارگذاری شده باشند.');
    const rootId = category.parentId;
    if (!rootId || !await this.categories.exists({ _id: rootId, level: 1, isActive: true, archivedAt: null })) throw new BadRequestException('دسته ریشه محصول فعال نیست.');
    const definitions = await this.definitions.find({ categoryId: rootId, isActive: true }).lean().exec();
    const attributes = validateCatalogProductAttributes(definitions, input.attributes ?? [], true, false, true);
    const proposal = { ...input, attributes };
    delete proposal.sku;
    return this.requests.create({ organizationId: oid(organizationId), subjectId: oid(req.member.sub), categoryId: category._id, proposal, status: 'pending_review' });
  }
}

@Controller('panel/producer-catalog-requests')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN)
export class PanelProducerCatalogRequestController {
  constructor(
    private readonly upgrades: AccountUpgradeService,
    @InjectModel('ProducerCatalogRequest') private readonly requests: Model<any>,
    @InjectModel(ProductRecord.name) private readonly products: Model<ProductRecord>,
    @InjectModel(CategoryRecord.name) private readonly categories: Model<CategoryRecord>,
    @InjectModel(CapabilityGrantRecord.name) private readonly grants: Model<CapabilityGrantRecord>,
  ) {}
  @Get()
  @RequireAccess('catalog.product.read')
  list(@Query('status') status = 'pending_review') {
    if (!['pending_review','approved','rejected'].includes(status)) throw new BadRequestException('وضعیت معتبر نیست.');
    return this.requests.find({ status }).sort({ createdAt: 1 }).limit(200).lean().exec();
  }
  @Post(':id/review')
  @RequireAccess('catalog.product.publish')
  async review(@Param('id') id: string, @Body() input: ReviewCatalogRequestDto, @Req() req: PanelRequest) {
    const row = await this.requests.findById(oid(id)).lean().exec() as any;
    if (!row) throw new NotFoundException('درخواست پیدا نشد.');
    const retry = row.status === 'approved' && row.publicationPending === true && input.decision === 'approved' && String(row.productId) === input.productId;
    if (row.status !== 'pending_review' && !retry) throw new ConflictException('درخواست قبلاً بررسی شده است.');
    if (!input.note.trim()) throw new BadRequestException('شرح بررسی الزامی است.');
    let productId: Types.ObjectId | null = null;
    if (input.decision === 'approved') {
      const now = new Date();
      if (!await this.grants.exists({ subjectId: row.subjectId, organizationId: null, scopeType: 'global', capability: 'service.producer.access', status: 'active', validFrom: { $lte: now }, $or: [{ validUntil: null }, { validUntil: { $gt: now } }] })) throw new ForbiddenException('مجوز تولیدکننده دیگر فعال نیست.');
      const auth = await this.upgrades.getProducerAuthorization(String(row.subjectId), String(row.organizationId));
      const allowed = new Set(auth.productCategoryCodes);
      const roots = await this.categories.find({ code: { $in: [...allowed] }, level: 1, isActive: true, archivedAt: null }).select('_id').lean().exec();
      const category = await this.categories.findOne({ _id: row.categoryId, level: 2, isActive: true, archivedAt: null }).lean().exec();
      if (!auth.approved || !category || !categoryInProducerScope(category, allowed, new Set(roots.map(r => String(r._id))))) throw new ForbiddenException('مجوز دسته‌بندی دیگر معتبر نیست.');
      if (!input.productId) throw new BadRequestException('محصول مرجع تأییدشده را مشخص کنید.');
      const product = await this.products.findOne({ _id: oid(input.productId), categoryId: row.categoryId, kind: ProductKind.MASTER, isActive: true, archivedAt: null }).lean().exec();
      if (!product) throw new BadRequestException('محصول مرجع فعال در دسته مجاز یافت نشد.');
      productId = product._id;
    }
    // Claim approval before publication. A failed publication is explicitly recoverable;
    // no product from this review is published before the approval decision is durable.
    const updated = retry ? row : await this.requests.findOneAndUpdate({ _id: row._id, status: 'pending_review' }, { $set: { status: input.decision, productId, publicationPending: input.decision === 'approved', reviewedBy: oid(req.user.userId), reviewedAt: new Date(), reviewNote: input.note.trim() } }, { returnDocument: 'after', runValidators: true }).lean().exec();
    if (!updated) throw new ConflictException('درخواست هم‌زمان بررسی شده است.');
    if (input.decision === 'approved') {
      const approvedProductId = productId;
      if (!approvedProductId) throw new ConflictException('شناسه محصول برای انتشار مشخص نشده است.');
      const product = await this.products.findOneAndUpdate(
        { _id: approvedProductId, categoryId: row.categoryId, kind: ProductKind.MASTER, isActive: true, archivedAt: null },
        { $set: { isPublished: true, publishedAt: new Date(), updatedBy: oid(req.user.userId) } },
        { returnDocument: 'after', runValidators: true },
      ).exec();
      if (!product) throw new ConflictException('انتشار محصول انجام نشد؛ وضعیت محصول را بررسی و انتشار را دوباره انجام دهید.');
      await this.requests.updateOne({ _id: row._id, status: 'approved', productId }, { $set: { publicationPending: false } }).exec();
      return this.requests.findById(row._id).lean().exec();
    }
    return updated;
  }
}

