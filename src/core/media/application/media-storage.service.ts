import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { normalizeStoredMediaReference } from '../../../platform/media/media-reference';
import { BrandRecord, CategoryRecord, ProductRecord } from '../../catalog/infrastructure/persistence/catalog.schema';
import { MediaFileRecord, MEDIA_CATEGORIES, MediaCategory } from '../infrastructure/persistence/media-file.schema';

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export type UploadedMediaFile = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
};

@Injectable()
export class MediaStorageService implements OnModuleInit {
  private readonly root: string;

  constructor(
    private readonly config: ConfigService,
    @InjectModel(MediaFileRecord.name) private readonly media: Model<MediaFileRecord>,
    @InjectModel(ProductRecord.name) private readonly products: Model<ProductRecord>,
    @InjectModel(CategoryRecord.name) private readonly categories: Model<CategoryRecord>,
    @InjectModel(BrandRecord.name) private readonly brands: Model<BrandRecord>,
  ) {
    this.root = resolve(process.cwd(), this.config.get<string>('UPLOAD_ROOT', './upload'));
  }

  async onModuleInit() {
    await Promise.all(MEDIA_CATEGORIES.map(category => mkdir(resolve(this.root, category), { recursive: true })));
  }

  private assertCategory(value: string): asserts value is MediaCategory {
    if (!MEDIA_CATEGORIES.includes(value as MediaCategory)) {
      throw new BadRequestException('دسته فایل معتبر نیست. دسته‌های مجاز: product، customer، business، category، brand و homepage.');
    }
  }

  private assertImage(file?: UploadedMediaFile) {
    if (!file?.buffer?.length) throw new BadRequestException('فایل تصویر انتخاب نشده است.');
    if (file.buffer.length > MAX_IMAGE_SIZE || file.size > MAX_IMAGE_SIZE) {
      throw new BadRequestException('حجم تصویر حداکثر ۵ مگابایت است.');
    }
    const signature = file.buffer;
    const actualMime =
      signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff ? 'image/jpeg' :
      signature.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? 'image/png' :
      signature.toString('ascii', 0, 4) === 'RIFF' && signature.toString('ascii', 8, 12) === 'WEBP' ? 'image/webp' : '';
    if (!actualMime || actualMime !== file.mimetype || !MIME_EXTENSIONS[actualMime]) {
      throw new BadRequestException('محتوای فایل باید تصویر معتبر JPG، PNG یا WEBP باشد.');
    }
    return { mimeType: actualMime, extension: MIME_EXTENSIONS[actualMime] };
  }

  private resolveStoredPath(relativePath: string) {
    const target = resolve(this.root, relativePath);
    if (!target.startsWith(this.root + sep)) throw new BadRequestException('مسیر فایل معتبر نیست.');
    return target;
  }

  async upload(categoryInput: string, file: UploadedMediaFile, uploadedBy: string) {
    this.assertCategory(categoryInput);
    const category = categoryInput;
    const { mimeType, extension } = this.assertImage(file);
    if (!Types.ObjectId.isValid(uploadedBy)) throw new BadRequestException('شناسه بارگذار معتبر نیست.');
    const fileName = randomUUID() + '.' + extension;
    const relativePath = category + '/' + fileName;
    const storedPath = this.resolveStoredPath(relativePath);
    const safeOriginalName = String(file.originalname || 'image')
      .normalize('NFKC').replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(-180) || 'image';
    const isPublic = category !== 'customer';
    const publicUrl = isPublic ? '/upload/' + relativePath : null;

    await mkdir(resolve(this.root, category), { recursive: true });
    await writeFile(storedPath, file.buffer, { flag: 'wx' });
    try {
      const record = await this.media.create({
        category, fileName, originalName: safeOriginalName, relativePath, publicUrl,
        mimeType, size: file.buffer.length,
        sha256: createHash('sha256').update(file.buffer).digest('hex'),
        isPublic, uploadedBy: new Types.ObjectId(uploadedBy),
      });
      return {
        id: String(record._id), category, fileName, originalName: safeOriginalName,
        mimeType, size: record.size, sha256: record.sha256,
        publicUrl, storage: 'local', uploadedAt: record.createdAt,
      };
    } catch (error) {
      await unlink(storedPath).catch(() => undefined);
      throw error;
    }
  }

  async list(categoryInput?: string) {
    const filter: Record<string, unknown> = {};
    if (categoryInput) {
      this.assertCategory(categoryInput);
      filter.category = categoryInput;
    }
    return this.media.find(filter).sort({ createdAt: -1 }).limit(200).lean().exec();
  }

  async delete(id: string) {
    const file = await this.media.findById(id).exec();
    if (!file) throw new NotFoundException('فایل موردنظر پیدا نشد.');
    if (file.isPublic || file.publicUrl) {
      const normalizedUrl = typeof file.publicUrl === 'string'
        ? normalizeStoredMediaReference(file.publicUrl) as string
        : null;
      const candidates = Array.from(new Set([
        file.publicUrl,
        normalizedUrl,
        '/upload/' + String(file.relativePath).replace(/^\/+/, ''),
      ].filter((value): value is string => typeof value === 'string' && value.length > 0)));
      const reference = { $in: candidates };
      const [product, category, brand] = await Promise.all([
        this.products.exists({ $or: [{ imageUrl: reference }, { thumbnailUrl: reference }, { gallery: reference }] }),
        this.categories.exists({ $or: [{ imageUrl: reference }, { thumbnailUrl: reference }] }),
        this.brands.exists({ $or: [{ imageUrl: reference }, { thumbnailUrl: reference }] }),
      ]);
      const request = await this.media.db.collection('producer_catalog_requests').findOne({
        status: { $in: ['pending_review', 'approved'] },
        $or: [{ 'proposal.imageUrl': reference }, { 'proposal.thumbnailUrl': reference }, { 'proposal.gallery': reference }],
      }, { projection: { _id: 1 } });
      if (product || category || brand || request) {
        throw new ConflictException('این تصویر در کاتالوگ استفاده شده است؛ ابتدا تصویر جایگزین را ثبت کنید.');
      }
    }
    await unlink(this.resolveStoredPath(file.relativePath)).catch(error => {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    });
    await this.media.deleteOne({ _id: file._id }).exec();
    return { success: true, id };
  }
}
