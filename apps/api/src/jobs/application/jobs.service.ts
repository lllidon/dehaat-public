import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CoreIdentityClient, CoreMemberPrincipal } from '../../core-identity/core-identity.client';
import { ProviderProfileRecord } from '../../providers/infrastructure/provider.schema';
import { CreateServiceRequestIntegrationDto, UpdateServiceJobDto } from '../presentation/service-request.dto';
import { ServiceAssignmentRecord, ServiceRequestRecord } from '../infrastructure/service-job.schema';

@Injectable()
export class JobsService {
  constructor(
    private readonly identity: CoreIdentityClient,
    @InjectModel(ServiceRequestRecord.name) private readonly requests: Model<ServiceRequestRecord>,
    @InjectModel(ServiceAssignmentRecord.name) private readonly assignments: Model<ServiceAssignmentRecord>,
    @InjectModel(ProviderProfileRecord.name) private readonly profiles: Model<ProviderProfileRecord>,
  ) {}

  async createRequest(input: CreateServiceRequestIntegrationDto) {
    if (input.scheduledFrom && input.scheduledTo && new Date(input.scheduledFrom) >= new Date(input.scheduledTo)) {
      throw new BadRequestException('بازه زمانی درخواست معتبر نیست.');
    }
    const existing = await this.requests.findOne({ idempotencyKey: input.idempotencyKey }).lean().exec();
    if (existing) return { request: existing, duplicate: true };
    let request: any;
    try {
      request = await this.requests.create({
        ...input,
        scheduledFrom: input.scheduledFrom ? new Date(input.scheduledFrom) : null,
        scheduledTo: input.scheduledTo ? new Date(input.scheduledTo) : null,
        status: 'open',
      });
    } catch (error: any) {
      if (error?.code === 11000) {
        const duplicate = await this.requests.findOne({ idempotencyKey: input.idempotencyKey }).lean().exec();
        if (duplicate) return { request: duplicate, duplicate: true };
      }
      throw error;
    }

    const candidates = await this.profiles.find({ status: 'approved', serviceTypes: input.serviceCode })
      .select('_id').limit(100).lean().exec();
    if (candidates.length) {
      await this.assignments.bulkWrite(candidates.map(profile => ({
        updateOne: {
          filter: { requestId: request._id, providerProfileId: profile._id },
          update: { $setOnInsert: { requestId: request._id, providerProfileId: profile._id, status: 'offered', proofs: [] } },
          upsert: true,
        },
      })));
      request.status = 'assigned';
      request.candidateCount = candidates.length;
      await request.save();
    }
    return { request: request.toObject(), candidateCount: candidates.length, duplicate: false };
  }

  async listMine(member: CoreMemberPrincipal) {
    const profiles = await this.profiles.find({ subjectId: member.sub }).select('_id').lean().exec();
    if (!profiles.length) return [];
    return this.assignments.find({ providerProfileId: { $in: profiles.map(profile => profile._id) } })
      .sort({ createdAt: -1 }).limit(200).populate('requestId').lean().exec();
  }

  private async ownedAssignment(member: CoreMemberPrincipal, assignmentId: string) {
    if (!Types.ObjectId.isValid(assignmentId)) throw new BadRequestException('شناسه مأموریت معتبر نیست.');
    const profiles = await this.profiles.find({ subjectId: member.sub }).select('_id').lean().exec();
    const assignment = await this.assignments.findOne({ _id: assignmentId, providerProfileId: { $in: profiles.map(profile => profile._id) } }).exec();
    if (!assignment) throw new NotFoundException('مأموریت برای این ارائه‌دهنده پیدا نشد.');
    return assignment;
  }

  async respond(member: CoreMemberPrincipal, assignmentId: string, decision: 'accepted' | 'declined') {
    await this.identity.assertCapability(member.sub, 'service.assignment.accept');
    const assignment = await this.ownedAssignment(member, assignmentId);
    if (assignment.status !== 'offered') throw new ConflictException('این پیشنهاد قبلاً پاسخ داده شده یا دیگر فعال نیست.');
    assignment.status = decision;
    assignment.respondedAt = new Date();
    await assignment.save();
    if (decision === 'accepted') await this.requests.updateOne({ _id: assignment.requestId, status: 'open' }, { $set: { status: 'assigned' } });
    return assignment;
  }

  async updateStatus(member: CoreMemberPrincipal, assignmentId: string, input: UpdateServiceJobDto) {
    await this.identity.assertCapability(member.sub, 'service.job.update');
    const assignment = await this.ownedAssignment(member, assignmentId);
    if (input.status === 'in_progress' && assignment.status !== 'accepted') throw new ConflictException('شروع مأموریت فقط پس از پذیرش امکان‌پذیر است.');
    if (input.status === 'completed' && assignment.status !== 'in_progress') throw new ConflictException('تکمیل مأموریت فقط پس از شروع امکان‌پذیر است.');
    if (input.status === 'completed' && !input.proofs?.length) throw new BadRequestException('برای تکمیل مأموریت حداقل یک مدرک انجام لازم است.');
    const proofs = (input.proofs ?? []).map(proof => {
      if (!proof.storageKey || proof.storageKey.length > 300 || proof.storageKey.includes('..') || !proof.storageKey.startsWith('service-proofs/' + member.sub + '/')) {
        throw new BadRequestException('کلید مدرک انجام معتبر نیست.');
      }
      return { storageKey: proof.storageKey, note: proof.note?.slice(0, 500), uploadedAt: new Date() };
    });
    assignment.status = input.status;
    assignment.providerNote = input.providerNote?.trim();
    if (input.status === 'in_progress') assignment.startedAt = new Date();
    if (input.status === 'completed') { assignment.completedAt = new Date(); assignment.proofs.push(...proofs); }
    return assignment.save();
  }

  async getRequest(id: string) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('شناسه درخواست معتبر نیست.');
    const request = await this.requests.findById(id).lean().exec();
    if (!request) throw new NotFoundException('درخواست خدمت پیدا نشد.');
    return request;
  }
}
