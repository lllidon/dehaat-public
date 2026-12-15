import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';

export const HOMEPAGE_SLIDE_KEYS = ['products', 'weekly-basket', 'partnership'] as const;
export type HomepageSlideKey = typeof HOMEPAGE_SLIDE_KEYS[number];

export type HomepageSlideValue = {
  key: HomepageSlideKey;
  title: string;
  highlight: string;
  description: string;
  imageUrl: string;
  primaryButtonText: string;
  primaryButtonUrl: string;
  secondaryButtonText: string;
  secondaryButtonUrl: string;
  enabled: boolean;
  sortOrder: number;
};

export const DEFAULT_HOMEPAGE_SLIDES: HomepageSlideValue[] = [
  {
    key: 'products',
    title: 'دهات، بازار آنلاین',
    highlight: 'محصولات کشاورزی و سوپرمارکتی',
    description: 'خرید آسان و سریع محصولات تازه، مواد غذایی و کالاهای موردنیاز خانه؛ با دسترسی به تولیدکنندگان و کسب‌وکارهای معتبر در یک مسیر یکپارچه.',
    imageUrl: '',
    primaryButtonText: 'خرید و مشاهده محصولات',
    primaryButtonUrl: '/products',
    secondaryButtonText: 'مشاهده دسته‌بندی‌ها',
    secondaryButtonUrl: '/products',
    enabled: true,
    sortOrder: 1,
  },
  {
    key: 'weekly-basket',
    title: 'خرید هوشمند و منظم',
    highlight: 'سبد خرید هفتگی دهات',
    description: 'مایحتاج تازه و روزمره خانه را برنامه‌ریزی کنید و خریدهای هفتگی خود را ساده‌تر، منظم‌تر و یکپارچه‌تر انجام دهید.',
    imageUrl: '',
    primaryButtonText: 'ساخت سبد هفتگی',
    primaryButtonUrl: '/weekly-basket',
    secondaryButtonText: 'مشاهده محصولات',
    secondaryButtonUrl: '/products',
    enabled: true,
    sortOrder: 2,
  },
  {
    key: 'partnership',
    title: 'همراه ما در مسیر رشد',
    highlight: 'به خانواده دهات بپیوندید',
    description: 'تولیدکنندگان، کسب‌وکارها و سرویس‌دهندگان می‌توانند با حضور در اکوسیستم دهات، فعالیت خود را توسعه دهند و به بازار گسترده‌تری متصل شوند.',
    imageUrl: '',
    primaryButtonText: 'شروع همکاری',
    primaryButtonUrl: '/account',
    secondaryButtonText: 'آشنایی با خدمات',
    secondaryButtonUrl: '/services',
    enabled: true,
    sortOrder: 3,
  },
];

@Schema({ _id: false, versionKey: false })
export class HomepageSlideRecord {
  @Prop({ required: true, type: String, enum: HOMEPAGE_SLIDE_KEYS })
  key!: HomepageSlideKey;

  @Prop({ required: true, trim: true, maxlength: 140 })
  title!: string;

  @Prop({ required: true, trim: true, maxlength: 180 })
  highlight!: string;

  @Prop({ required: true, trim: true, maxlength: 1200 })
  description!: string;

  @Prop({ type: String, default: '', trim: true, maxlength: 2048 })
  imageUrl!: string;

  @Prop({ required: true, trim: true, maxlength: 70 })
  primaryButtonText!: string;

  @Prop({ required: true, trim: true, maxlength: 2048 })
  primaryButtonUrl!: string;

  @Prop({ required: true, trim: true, maxlength: 70 })
  secondaryButtonText!: string;

  @Prop({ required: true, trim: true, maxlength: 2048 })
  secondaryButtonUrl!: string;

  @Prop({ type: Boolean, default: true })
  enabled!: boolean;

  @Prop({ type: Number, min: 1, max: 3, default: 1 })
  sortOrder!: number;
}
export const HomepageSlideSchema = SchemaFactory.createForClass(HomepageSlideRecord);

@Schema({ collection: 'site_content', timestamps: true, versionKey: false, strict: 'throw' })
export class HomepageContentRecord {
  @Prop({ required: true, type: String, unique: true, default: 'homepage', immutable: true })
  key!: string;

  @Prop({ type: [HomepageSlideSchema], default: [] })
  slides!: HomepageSlideRecord[];

  @Prop({ type: MongoSchema.Types.ObjectId, default: null })
  updatedBy!: Types.ObjectId | null;

  createdAt!: Date;
  updatedAt!: Date;
}
export const HomepageContentSchema = SchemaFactory.createForClass(HomepageContentRecord);
HomepageContentSchema.index({ key: 1 }, { unique: true, name: 'uniq_site_content_key' });
