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

  private distanceKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
    const radians = (value: number) => value * Math.PI / 180;
    const dLat = radians(b.latitude - a.latitude), dLon = radians(b.longitude - a.longitude);
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }

  private servesLocation(profile: ProviderProfileRecord, location: CreateServiceRequestIntegrationDto['location']) {
    return profile.serviceAreas.some(area => {
      if (area.cityCode && location.cityCode && area.cityCode === location.cityCode) return true;
      if (area.provinceCode && location.provinceCode && area.provinceCode === location.provinceCode && !area.cityCode) return true;
      if (area.latitude != null && area.longitude != null) {
        const radius = area.radiusKm && area.radiusKm > 0 ? area.radiusKm : 50;
        return this.distanceKm({ latitude: area.latitude, longitude: area.longitude }, location) <= radius;
      }
      return !area.cityCode && !area.provinceCode && area.latitude == null && area.longitude == null;
    });
  }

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

    const matchingProfiles = await this.profiles.find({ status: 'approved', serviceTypes: input.serviceCode })
      .limit(500).lean().exec();
    const locationCandidates = matchingProfiles.filter(profile => this.servesLocation(profile, input.location));
    const activeCounts = locationCandidates.length ? await this.assignments.aggregate([
      { $match: { providerProfileId: { $in: locationCandidates.map(profile => profile._id) }, status: { $in: ['offered', 'accepted', 'in_progress'] } } },
      { $group: { _id: '$providerProfileId', count: { $sum: 1 } } },
    ]).exec() : [];
    const counts = new Map(activeCounts.map(item => [String(item._id), item.count]));
    const candidates = locationCandidates.filter(profile => (counts.get(String(profile._id)) ?? 0) < profile.capacity).slice(0, 100);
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
    if (!Types.ObjectId.isValid(assignmentId)) throw new BadRequestException('شناسه مأموریت معتبر نیست.');
    const profiles = await this.profiles.find({ subjectId: member.sub }).select('_id').lean().exec();
    const assignment = await this.assignments.findOneAndUpdate(
      { _id: assignmentId, providerProfileId: { $in: profiles.map(profile => profile._id) }, status: 'offered' },
      { $set: { status: decision, respondedAt: new Date() } }, { new: true },
    ).exec();
    if (!assignment) throw new ConflictException('این پیشنهاد قبلاً پاسخ داده شده یا متعلق به شما نیست.');
    if (decision === 'accepted') await this.requests.updateOne({ _id: assignment.requestId, status: 'open' }, { $set: { status: 'assigned' } });
    return assignment;
  }

  async updateStatus(member: CoreMemberPrincipal, assignmentId: string, input: UpdateServiceJobDto) {
    await this.identity.assertCapability(member.sub, 'service.job.update');
    if (!Types.ObjectId.isValid(assignmentId)) throw new BadRequestException('شناسه مأموریت معتبر نیست.');
    if (input.status === 'completed' && !input.proofs?.length) throw new BadRequestException('برای تکمیل مأموریت حداقل یک مدرک انجام لازم است.');
    const proofs = (input.proofs ?? []).map(proof => {
      if (!proof.storageKey || proof.storageKey.length > 300 || proof.storageKey.includes('..') || !proof.storageKey.startsWith('service-proofs/' + member.sub + '/')) {
        throw new BadRequestException('کلید مدرک انجام معتبر نیست.');
      }
      return { storageKey: proof.storageKey, note: proof.note?.slice(0, 500), uploadedAt: new Date() };
    });
    const profiles = await this.profiles.find({ subjectId: member.sub }).select('_id').lean().exec();
    const expectedStatus = input.status === 'in_progress' ? 'accepted' : 'in_progress';
    const set: any = { status: input.status, providerNote: input.providerNote?.trim() };
    if (input.status === 'in_progress') set.startedAt = new Date();
    if (input.status === 'completed') set.completedAt = new Date();
    const updated = await this.assignments.findOneAndUpdate(
      { _id: assignmentId, providerProfileId: { $in: profiles.map(profile => profile._id) }, status: expectedStatus },
      { $set: set, ...(proofs.length ? { $push: { proofs: { $each: proofs } } } : {}) }, { new: true },
    ).exec();
    if (!updated) throw new ConflictException('وضعیت مأموریت تغییر کرده است؛ اطلاعات را تازه‌سازی کنید.');
    return updated;
  }

  async getRequest(id: string, requesterOrganizationId: string) {
    if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(requesterOrganizationId)) throw new BadRequestException('شناسه درخواست یا سازمان معتبر نیست.');
    const request = await this.requests.findOne({ _id: id, requesterOrganizationId }).lean().exec();
    if (!request) throw new NotFoundException('درخواست خدمت پیدا نشد.');
    return request;
  }
}
