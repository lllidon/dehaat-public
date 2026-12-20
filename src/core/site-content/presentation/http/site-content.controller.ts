import {
  BadRequestException, Body, Controller, Get, Put, Req, UseGuards,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Model, Types } from 'mongoose';
import { PanelAccessGuard, PanelRequest } from '../../../identity/presentation/http/guards/panel-access.guard';
import { RequireRoles } from '../../../identity/presentation/http/decorators/require-roles.decorator';
import { PlatformRole } from '../../../identity/domain/platform-role';
import {
  DEFAULT_HOMEPAGE_SLIDES, HOMEPAGE_SLIDE_KEYS, HomepageContentRecord, HomepageSlideValue,
} from '../../infrastructure/persistence/homepage-content.schema';

function normalizeSlide(input: any, index: number): HomepageSlideValue {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new BadRequestException('ساختار یکی از اسلایدها معتبر نیست.');
  }
  const key = String(input.key ?? '');
  if (!HOMEPAGE_SLIDE_KEYS.includes(key as any)) {
    throw new BadRequestException('شناسه اسلاید معتبر نیست.');
  }
  const text = (field: string, label: string, max: number, required = true) => {
    const value = typeof input[field] === 'string' ? input[field].trim() : '';
    if (required && !value) throw new BadRequestException(label + ' الزامی است.');
    if (value.length > max) throw new BadRequestException(label + ' بیش از حد مجاز طولانی است.');
    return value;
  };
  const safeUrl = (field: string, label: string, required: boolean) => {
    const value = text(field, label, 2048, required);
    if (!value) return '';
    if (!value.startsWith('/') && !/^https?:\/\//i.test(value)) {
      throw new BadRequestException(label + ' باید یک مسیر داخلی یا نشانی HTTP/HTTPS باشد.');
    }
    if (value.startsWith('//')) throw new BadRequestException(label + ' معتبر نیست.');
    return value;
  };
  const imageUrl = safeUrl('imageUrl', 'نشانی تصویر', false);
  if (imageUrl && !/^https?:\/\//i.test(imageUrl) && !imageUrl.startsWith('/upload/')) {
    throw new BadRequestException('تصویر اسلاید باید از مسیر رسانه عمومی یا یک نشانی HTTP/HTTPS باشد.');
  }
  return {
    key: key as HomepageSlideValue['key'],
    title: text('title', 'متن اصلی', 140),
    highlight: text('highlight', 'متن دوم', 180),
    description: text('description', 'زیرمتن', 1200),
    imageUrl,
    primaryButtonText: text('primaryButtonText', 'عنوان دکمه اول', 70),
    primaryButtonUrl: safeUrl('primaryButtonUrl', 'لینک دکمه اول', true),
    secondaryButtonText: text('secondaryButtonText', 'عنوان دکمه دوم', 70),
    secondaryButtonUrl: safeUrl('secondaryButtonUrl', 'لینک دکمه دوم', true),
    enabled: input.enabled !== false,
    sortOrder: index + 1,
  };
}

@ApiTags('Public / Site Content')
@Controller('public/site-content')
export class PublicSiteContentController {
  constructor(
    @InjectModel(HomepageContentRecord.name) private readonly content: Model<HomepageContentRecord>,
  ) {}

  @Get('homepage')
  @ApiOperation({ summary: 'Get the currently published homepage slider slides.' })
  async homepage() {
    const document = await this.content.findOne({ key: 'homepage' }).lean().exec();
    const slides = (document?.slides?.length ? document.slides : DEFAULT_HOMEPAGE_SLIDES)
      .filter(slide => slide.enabled !== false)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    return { slides };
  }
}

@ApiTags('Panel / Site Content')
@ApiBearerAuth('panel-access-token')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN)
@Controller('panel/site-content')
export class PanelSiteContentController {
  constructor(
    @InjectModel(HomepageContentRecord.name) private readonly content: Model<HomepageContentRecord>,
  ) {}

  @Get('homepage')
  @ApiOperation({ summary: 'Read editable homepage slider content.' })
  async getHomepage() {
    const document = await this.content.findOne({ key: 'homepage' }).lean().exec();
    return { slides: document?.slides?.length ? document.slides : DEFAULT_HOMEPAGE_SLIDES };
  }

  @Put('homepage')
  @ApiOperation({ summary: 'Replace all three homepage slider slides.' })
  async updateHomepage(@Body() body: { slides?: unknown[] }, @Req() request: PanelRequest) {
    if (!Array.isArray(body?.slides) || body.slides.length !== 3) {
      throw new BadRequestException('برای صفحه اصلی باید دقیقاً سه اسلاید ارسال شود.');
    }
    const slides = body.slides.map((slide, index) => normalizeSlide(slide, index));
    const keys = new Set(slides.map(slide => slide.key));
    if (keys.size !== HOMEPAGE_SLIDE_KEYS.length || HOMEPAGE_SLIDE_KEYS.some(key => !keys.has(key))) {
      throw new BadRequestException('هر سه اسلاید محصولات، سبد هفتگی و همکاری باید دقیقاً یک‌بار ثبت شوند.');
    }
    if (!slides.some(slide => slide.enabled)) {
      throw new BadRequestException('حداقل یک اسلاید باید فعال باشد.');
    }
    const updatedBy = Types.ObjectId.isValid(request.user.userId)
      ? new Types.ObjectId(request.user.userId)
      : null;
    const saved = await this.content.findOneAndUpdate(
      { key: 'homepage' },
      { $set: { slides, updatedBy } },
      { returnDocument: 'after', upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).lean().exec();
    return { success: true, slides: saved?.slides ?? slides, updatedAt: saved?.updatedAt ?? new Date() };
  }
}

