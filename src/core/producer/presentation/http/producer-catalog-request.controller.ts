import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, NotFoundException, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Schema, Types } from 'mongoose';
import { IsMongoId, IsIn, IsString, Length, Matches, IsOptional, MaxLength } from 'class-validator';
import { CategoryRecord, ProductRecord } from '../../../catalog/infrastructure/persistence/catalog.schema';
import { CreateProductDto } from '../../../catalog/presentation/http/dto/catalog-admin.dto';
import { MemberAccessGuard, MemberRequest } from '../../../identity/presentation/http/guards/member-access.guard';
import { PanelAccessGuard, PanelRequest } from '../../../identity/presentation/http/guards/panel-access.guard';
import { RequireRoles } from '../../../identity/presentation/http/decorators/require-roles.decorator';
import { RequireAccess } from '../../../identity/presentation/http/guards/require-access.decorator';
import { PlatformRole } from '../../../identity/domain/platform-role';
import { ProducerProfileService } from '../../application/producer-profile.service';

export const ProducerCatalogRequestSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, required: true },
  subjectId: { type: Schema.Types.ObjectId, required: true },
  categoryId: { type: Schema.Types.ObjectId, required: true },
  proposal: { type: Schema.Types.Mixed, required: true },
  status: { type: String, enum: ['pending_review', 'approved', 'rejected'], default: 'pending_review', required: true },
  productId: { type: Schema.Types.ObjectId, default: null },
  reviewedBy: { type: Schema.Types.ObjectId, default: null },
  reviewedAt: { type: Date, default: null },
  reviewNote: { type: String, default: '' },
}, { collection: 'producer_catalog_requests', timestamps: true, strict: 'throw' });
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
    private readonly profiles: ProducerProfileService,
    @InjectModel(CategoryRecord.name) private readonly categories: Model<CategoryRecord>,
    @InjectModel('ProducerCatalogRequest') private readonly requests: Model<any>,
  ) {}
  private async scope(organizationId: string, subjectId: string) {
    const auth = await this.profiles.getAuthorizationForIntegration(organizationId, subjectId);
    if (!auth.approved) throw new ForbiddenException('مجوز تولیدکنندگی فعال نیست.');
    const allowed = new Set(auth.productCategoryCodes);
    const roots = await this.categories.find({ code: { $in: [...allowed] }, level: 1, isActive: true, archivedAt: null }).select('_id').lean().exec();
    return { allowed, roots: new Set(roots.map(row => String(row._id))) };
  }
  @Get('categories')
  async listCategories(@Param('organizationId') organizationId: string, @Req() req: MemberRequest) {
    const { allowed, roots } = await this.scope(organizationId, req.member.sub);
    return this.categories.find({ isActive: true, archivedAt: null, $or: [{ code: { $in: [...allowed] } }, { ancestorIds: { $in: [...roots].map(oid) } }] }).sort({ level: 1, name: 1 }).lean().exec();
  }
  @Post('categories')
  async createCategory(@Param('organizationId') organizationId: string, @Req() req: MemberRequest, @Body() input: ProducerCategoryDto) {
    const { roots } = await this.scope(organizationId, req.member.sub);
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
    await this.scope(organizationId, req.member.sub);
    return this.requests.find({ organizationId: oid(organizationId) }).sort({ createdAt: -1 }).limit(200).lean().exec();
  }
  @Post('product-requests')
  async submit(@Param('organizationId') organizationId: string, @Req() req: MemberRequest, @Body() input: ProducerProductRequestDto) {
    const { allowed, roots } = await this.scope(organizationId, req.member.sub);
    const category = await this.categories.findOne({ _id: oid(input.categoryId), level: 2, isActive: true, archivedAt: null }).lean().exec();
    if (!category || !categoryInProducerScope(category, allowed, roots)) throw new ForbiddenException('دسته‌بندی محصول خارج از مجوز است.');
    const proposal = { ...input };
    delete proposal.sku;
    return this.requests.create({ organizationId: oid(organizationId), subjectId: oid(req.member.sub), categoryId: category._id, proposal, status: 'pending_review' });
  }
}

@Controller('panel/producer-catalog-requests')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN)
export class PanelProducerCatalogRequestController {
  constructor(
    private readonly profiles: ProducerProfileService,
    @InjectModel('ProducerCatalogRequest') private readonly requests: Model<any>,
    @InjectModel(ProductRecord.name) private readonly products: Model<ProductRecord>,
    @InjectModel(CategoryRecord.name) private readonly categories: Model<CategoryRecord>,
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
    if (row.status !== 'pending_review') throw new ConflictException('درخواست قبلاً بررسی شده است.');
    if (!input.note.trim()) throw new BadRequestException('شرح بررسی الزامی است.');
    let productId: Types.ObjectId | null = null;
    if (input.decision === 'approved') {
      const auth = await this.profiles.getAuthorizationForIntegration(String(row.organizationId), String(row.subjectId));
      const allowed = new Set(auth.productCategoryCodes);
      const roots = await this.categories.find({ code: { $in: [...allowed] }, level: 1, isActive: true, archivedAt: null }).select('_id').lean().exec();
      const category = await this.categories.findOne({ _id: row.categoryId, level: 2, isActive: true, archivedAt: null }).lean().exec();
      if (!auth.approved || !category || !categoryInProducerScope(category, allowed, new Set(roots.map(r => String(r._id))))) throw new ForbiddenException('مجوز دسته‌بندی دیگر معتبر نیست.');
      if (!input.productId) throw new BadRequestException('محصول مرجع تأییدشده را مشخص کنید.');
      const product = await this.products.findOne({ _id: oid(input.productId), categoryId: row.categoryId, isPublished: true, isActive: true, archivedAt: null }).lean().exec();
      if (!product) throw new BadRequestException('محصول مرجع منتشرشده در دسته مجاز یافت نشد.');
      productId = product._id;
    }
    const updated = await this.requests.findOneAndUpdate({ _id: row._id, status: 'pending_review' }, { $set: { status: input.decision, productId, reviewedBy: oid(req.user.userId), reviewedAt: new Date(), reviewNote: input.note.trim() } }, { new: true, runValidators: true }).lean().exec();
    if (!updated) throw new ConflictException('درخواست هم‌زمان بررسی شده است.');
    return updated;
  }
}
