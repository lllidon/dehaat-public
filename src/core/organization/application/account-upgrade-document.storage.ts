import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection, Types } from 'mongoose';
import { GridFSBucket, ObjectId } from 'mongodb';
import { createHash, randomUUID } from 'node:crypto';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

export type UploadedEvidenceFile = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
};

@Injectable()
export class AccountUpgradeDocumentStorage {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  private bucket() {
    if (!this.connection.db) throw new Error('MongoDB connection is not ready.');
    return new GridFSBucket(this.connection.db, { bucketName: 'account_upgrade_documents' });
  }

  private assertFile(file: UploadedEvidenceFile) {
    if (!file?.buffer?.length) throw new BadRequestException('فایل مدرک انتخاب نشده است.');
    if (file.size > MAX_FILE_SIZE || file.buffer.length > MAX_FILE_SIZE) {
      throw new BadRequestException('حجم هر مدرک حداکثر ۱۰ مگابایت است.');
    }
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException('فرمت مجاز مدرک فقط PDF، JPG، PNG یا WEBP است.');
    }
    const b = file.buffer;
    const valid =
      (file.mimetype === 'image/jpeg' && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) ||
      (file.mimetype === 'image/png' && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ||
      (file.mimetype === 'image/webp' && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') ||
      (file.mimetype === 'application/pdf' && b.toString('ascii', 0, 5) === '%PDF-');
    if (!valid) throw new BadRequestException('محتوای فایل با فرمت اعلام‌شده مطابقت ندارد.');
  }

  async upload(memberId: string, roleCode: string, documentType: string, file: UploadedEvidenceFile) {
    this.assertFile(file);
    const sha256 = createHash('sha256').update(file.buffer).digest('hex');
    const safeName = String(file.originalname || 'evidence')
      .normalize('NFKC').replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(-100) || 'evidence';
    const bucket = this.bucket();
    const upload = bucket.openUploadStream(randomUUID() + '-' + safeName, {
      contentType: file.mimetype,
      metadata: {
        ownerMemberId: memberId,
        roleCode,
        documentType,
        originalName: safeName,
        sha256,
        size: file.buffer.length,
        uploadedAt: new Date(),
        linkedAt: null,
      },
    });
    await new Promise<void>((resolve, reject) => {
      upload.once('error', reject);
      upload.once('finish', () => resolve());
      upload.end(file.buffer);
    });
    return {
      id: String(upload.id),
      documentType,
      fileName: safeName,
      mimeType: file.mimetype,
      size: file.buffer.length,
      sha256,
      uploadedAt: new Date(),
      verificationStatus: 'pending',
    };
  }

  async assertOwnedFiles(memberId: string, roleCode: string, ids: string[], allowedTypes: string[], amendsRequestId?: string) {
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.some(id => !Types.ObjectId.isValid(id))) {
      throw new BadRequestException('شناسه یکی از مدارک معتبر نیست.');
    }
    if (!uniqueIds.length) return [];
    const files = await this.bucket().find({
      _id: { $in: uniqueIds.map(id => new ObjectId(id)) },
      'metadata.ownerMemberId': memberId,
      'metadata.roleCode': roleCode,
      $or: [
        { 'metadata.linkedAt': null },
        ...(amendsRequestId ? [{ 'metadata.requestId': amendsRequestId }] : []),
      ],
    }).toArray();
    if (files.length !== uniqueIds.length) {
      throw new BadRequestException('یکی از مدارک بارگذاری‌شده متعلق به این پرونده نیست یا قبلاً استفاده شده است.');
    }
    const mapped = files.map(file => ({
      fileId: file._id,
      documentType: String(file.metadata?.documentType ?? ''),
      fileName: String(file.metadata?.originalName ?? file.filename),
      mimeType: String(file.contentType ?? 'application/octet-stream'),
      size: Number(file.length),
      sha256: String(file.metadata?.sha256 ?? ''),
      uploadedAt: file.uploadDate ?? new Date(),
      verificationStatus: 'pending',
    }));
    if (mapped.some(file => !allowedTypes.includes(file.documentType))) {
      throw new BadRequestException('نوع یکی از مدارک با خدمت انتخاب‌شده مطابقت ندارد.');
    }
    return mapped;
  }

  async linkFiles(memberId: string, ids: string[], requestId: string) {
    if (!ids.length || !this.connection.db) return;
    await this.connection.db.collection('account_upgrade_documents.files').updateMany(
      {
        _id: { $in: ids.map(id => new ObjectId(id)) },
        'metadata.ownerMemberId': memberId,
        'metadata.linkedAt': null,
      },
      { $set: { 'metadata.requestId': requestId, 'metadata.linkedAt': new Date() } },
    );
  }

  async getDocument(id: string, ownerMemberId?: string) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('شناسه مدرک معتبر نیست.');
    const filter: Record<string, unknown> = { _id: new ObjectId(id) };
    if (ownerMemberId) filter['metadata.ownerMemberId'] = ownerMemberId;
    const files = await this.bucket().find(filter).limit(1).toArray();
    const file = files[0];
    if (!file) throw new NotFoundException('مدرک پیدا نشد یا اجازه مشاهده آن را ندارید.');
    return { file, stream: this.bucket().openDownloadStream(file._id) };
  }
}
