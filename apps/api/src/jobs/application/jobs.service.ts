import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CoreIdentityClient, CoreMemberPrincipal } from '../../core-identity/core-identity.client';
import { ProviderProfileRecord } from '../../providers/infrastructure/provider.schema';
import { AcceptServiceQuoteDto, CreateServiceRequestIntegrationDto, SubmitServiceQuoteDto, UpdateServiceJobDto } from '../presentation/service-request.dto';
import { ServiceAssignmentRecord, ServiceRequestRecord } from '../infrastructure/service-job.schema';

const ACTIVE_ASSIGNMENT_STATES = ['offered', 'accepted', 'quoted', 'in_progress'];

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

  private async reserveProviderCapacity(profileId: Types.ObjectId) {
    let profile = await this.profiles.findById(profileId).lean().exec();
    if (!profile || profile.status !== 'approved') return null;
    if (profile.activeAssignmentCount == null) {
      const existingCount = await this.assignments.countDocuments({
        providerProfileId: profileId,
        status: { $in: ACTIVE_ASSIGNMENT_STATES },
        $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gt: new Date() } }],
      }).exec();
      await this.profiles.updateOne(
        { _id: profileId, activeAssignmentCount: { $exists: false } },
        { $set: { activeAssignmentCount: existingCount } },
      ).exec();
    }
    return this.profiles.findOneAndUpdate(
      {
        _id: profileId,
        status: 'approved',
        $expr: {
          $lt: [
            { $ifNull: ['$activeAssignmentCount', 0] },
            { $ifNull: ['$capacity', 1] },
          ],
        },
      },
      { $inc: { activeAssignmentCount: 1 } },
      { new: true },
    ).lean().exec();
  }

  private async expireStaleOffers() {
    const now = new Date();
    const expired = await this.assignments.find({
      status: { $in: ['offered', 'accepted', 'quoted'] },
      expiresAt: { $ne: null, $lte: now },
    }).select('_id providerProfileId requestId').lean().exec();
    const requestIds = new Set<string>();
    for (const assignment of expired) {
      const result = await this.assignments.updateOne(
        { _id: assignment._id, status: { $in: ['offered', 'accepted', 'quoted'] }, expiresAt: { $ne: null, $lte: now } },
        { $set: { status: 'cancelled' } },
      ).exec();
      if (result.modifiedCount === 1) {
        await this.releaseProviderCapacity(assignment.providerProfileId);
        requestIds.add(String(assignment.requestId));
      }
    }
    for (const requestId of requestIds) {
      const remaining = await this.assignments.countDocuments({
        requestId,
        status: { $in: ACTIVE_ASSIGNMENT_STATES },
        $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }],
      }).exec();
      if (!remaining) await this.requests.updateOne(
        { _id: requestId, status: 'offered', selectedAssignmentId: null },
        { $set: { status: 'open' } },
      ).exec();
    }
  }

  private async releaseProviderCapacity(profileId: Types.ObjectId) {
    await this.profiles.updateOne(
      { _id: profileId, activeAssignmentCount: { $gt: 0 } },
      { $inc: { activeAssignmentCount: -1 } },
    ).exec();
  }

  async createRequest(input: CreateServiceRequestIntegrationDto) {
    await this.expireStaleOffers();
    if (input.scheduledFrom && input.scheduledTo && new Date(input.scheduledFrom) >= new Date(input.scheduledTo)) {
      throw new BadRequestException('بازه زمانی درخواست معتبر نیست.');
    }
    const existing = await this.requests.findOne({ idempotencyKey: input.idempotencyKey }).lean().exec();
    if (existing) return { request: existing, candidateCount: existing.candidateCount ?? 0, duplicate: true };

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
        if (duplicate) return { request: duplicate, candidateCount: duplicate.candidateCount ?? 0, duplicate: true };
      }
      throw error;
    }

    const matchingProfiles = await this.profiles.find({ status: 'approved', serviceTypes: input.serviceCode })
      .limit(500).lean().exec();
    const locationCandidates = matchingProfiles.filter(profile => this.servesLocation(profile, input.location));
    let candidateCount = 0;

    for (const profile of locationCandidates) {
      const duplicateAssignment = await this.assignments.findOne({
        requestId: request._id, providerProfileId: profile._id,
      }).lean().exec();
      if (duplicateAssignment) { candidateCount += 1; continue; }

      const capacity = await this.reserveProviderCapacity(profile._id);
      if (!capacity) continue;
      try {
        await this.assignments.create({
          requestId: request._id,
          providerProfileId: profile._id,
          status: 'offered',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          proofs: [],
        });
        candidateCount += 1;
      } catch (error: any) {
        await this.releaseProviderCapacity(profile._id);
        if (error?.code !== 11000) throw error;
        if (await this.assignments.exists({ requestId: request._id, providerProfileId: profile._id })) candidateCount += 1;
      }
      if (candidateCount >= 100) break;
    }

    request.status = candidateCount ? 'offered' : 'open';
    request.candidateCount = candidateCount;
    await request.save();
    return { request: request.toObject(), candidateCount, duplicate: false };
  }

  async listMine(member: CoreMemberPrincipal) {
    await this.expireStaleOffers();
    const profiles = await this.profiles.find({ subjectId: member.sub }).select('_id').lean().exec();
    if (!profiles.length) return [];
    return this.assignments.find({ providerProfileId: { $in: profiles.map(profile => profile._id) } })
      .sort({ createdAt: -1 }).limit(200).populate('requestId').lean().exec();
  }

  async respond(member: CoreMemberPrincipal, assignmentId: string, decision: 'accepted' | 'declined') {
    await this.expireStaleOffers();
    await this.identity.assertCapability(member.sub, 'service.assignment.accept');
    if (!Types.ObjectId.isValid(assignmentId)) throw new BadRequestException('شناسه مأموریت معتبر نیست.');
    const profiles = await this.profiles.find({ subjectId: member.sub }).select('_id').lean().exec();
    const assignment = await this.assignments.findOneAndUpdate(
      { _id: assignmentId, providerProfileId: { $in: profiles.map(profile => profile._id) }, status: 'offered' },
      { $set: { status: decision, respondedAt: new Date(), expiresAt: decision === 'accepted' ? new Date(Date.now() + 24 * 60 * 60 * 1000) : null } },
      { new: true },
    ).exec();
    if (!assignment) throw new ConflictException('این پیشنهاد قبلاً پاسخ داده شده یا متعلق به شما نیست.');

    if (decision === 'declined') {
      await this.releaseProviderCapacity(assignment.providerProfileId);
      const remaining = await this.assignments.countDocuments({
        requestId: assignment.requestId, status: { $in: ACTIVE_ASSIGNMENT_STATES },
      }).exec();
      if (!remaining) await this.requests.updateOne(
        { _id: assignment.requestId, status: 'offered', selectedAssignmentId: null },
        { $set: { status: 'open' } },
      ).exec();
    }
    return assignment;
  }

  async submitQuote(member: CoreMemberPrincipal, assignmentId: string, input: SubmitServiceQuoteDto) {
    await this.expireStaleOffers();
    await this.identity.assertCapability(member.sub, 'service.assignment.accept');
    if (!Types.ObjectId.isValid(assignmentId)) throw new BadRequestException('شناسه مأموریت معتبر نیست.');
    if (input.expiresAt && new Date(input.expiresAt).getTime() <= Date.now()) {
      throw new BadRequestException('تاریخ انقضای پیشنهاد باید در آینده باشد.');
    }
    const profiles = await this.profiles.find({ subjectId: member.sub }).select('_id').lean().exec();
    const updated = await this.assignments.findOneAndUpdate(
      { _id: assignmentId, providerProfileId: { $in: profiles.map(profile => profile._id) }, status: { $in: ['accepted', 'quoted'] } },
      { $set: {
        status: 'quoted',
        quotedAmountMinor: input.amountMinor,
        quoteCurrencyCode: input.currencyCode.toUpperCase(),
        quoteUnitCode: input.unitCode?.trim().toLowerCase() || null,
        quoteNote: input.note?.trim() || '',
        quoteSubmittedAt: new Date(),
        quoteExpiresAt: input.expiresAt ? new Date(input.expiresAt) : new Date(Date.now() + 48 * 60 * 60 * 1000),
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : new Date(Date.now() + 48 * 60 * 60 * 1000),
      } },
      { new: true },
    ).exec();
    if (!updated) throw new ConflictException('برای ثبت پیشنهاد قیمت ابتدا باید درخواست را بپذیرید و وضعیت آن هنوز قابل پیشنهاد باشد.');
    return updated;
  }

  async acceptQuote(requestId: string, input: AcceptServiceQuoteDto) {
    await this.expireStaleOffers();
    if (!Types.ObjectId.isValid(input.requesterOrganizationId) || !Types.ObjectId.isValid(input.assignmentId) ||
        !Types.ObjectId.isValid(requestId)) {
      throw new BadRequestException('شناسه درخواست، سازمان یا پیشنهاد قیمت معتبر نیست.');
    }
    const targetRequest = await this.requests.findOne({
      _id: requestId,
      requesterOrganizationId: input.requesterOrganizationId,
    }).exec();
    if (!targetRequest) throw new NotFoundException('درخواست خدمت متعلق به این سازمان پیدا نشد.');

    const selectedId = targetRequest.selectedAssignmentId ? String(targetRequest.selectedAssignmentId) : '';
    if (targetRequest.status === 'assigned' && selectedId === input.assignmentId) {
      const selectedAssignment = await this.assignments.findOne({ _id: input.assignmentId, requestId }).exec();
      if (!selectedAssignment) throw new ConflictException('ارجاع انتخاب‌شده در وضعیت معتبر نیست.');
      await this.cancelCompetingAssignments(targetRequest._id, selectedAssignment._id);
      return {
        request: await this.requests.findById(targetRequest._id).lean().exec(),
        assignment: await this.assignments.findById(selectedAssignment._id).lean().exec(),
        duplicate: true,
      };
    }
    if (!['open', 'offered'].includes(targetRequest.status) || selectedId) {
      throw new ConflictException('این درخواست قبلاً به ارائه‌دهنده دیگری واگذار شده یا دیگر قابل انتخاب نیست.');
    }

    const assignment = await this.assignments.findOne({
      _id: input.assignmentId,
      requestId,
      status: 'quoted',
    }).exec();
    if (!assignment) throw new NotFoundException('پیشنهاد قیمت معتبر و قابل انتخاب پیدا نشد.');
    if (assignment.quoteExpiresAt && new Date(assignment.quoteExpiresAt).getTime() <= Date.now()) {
      throw new ConflictException('اعتبار پیشنهاد قیمت به پایان رسیده است.');
    }

    const priorStatus = targetRequest.status;
    const claimed = await this.requests.updateOne(
      {
        _id: targetRequest._id,
        requesterOrganizationId: input.requesterOrganizationId,
        status: { $in: ['open', 'offered'] },
        selectedAssignmentId: null,
      },
      { $set: {
        status: 'assigned',
        selectedAssignmentId: assignment._id,
        agreedAmountMinor: assignment.quotedAmountMinor,
        agreedCurrencyCode: assignment.quoteCurrencyCode,
        agreedUnitCode: assignment.quoteUnitCode,
        agreedAt: new Date(),
      } },
    ).exec();
    if (claimed.modifiedCount !== 1) {
      const latest = await this.requests.findById(targetRequest._id).lean().exec();
      if (latest?.status === 'assigned' && String(latest.selectedAssignmentId) === input.assignmentId) {
        const selectedAssignment = await this.assignments.findById(input.assignmentId).exec();
        if (selectedAssignment) {
          await this.cancelCompetingAssignments(targetRequest._id, selectedAssignment._id);
          return { request: latest, assignment: selectedAssignment.toObject(), duplicate: true };
        }
      }
      throw new ConflictException('این درخواست هم‌زمان به ارائه‌دهنده دیگری واگذار شده است.');
    }

    const selected = await this.assignments.updateOne(
      { _id: assignment._id, requestId: targetRequest._id, status: 'quoted' },
      { $set: { status: 'accepted', selectedAt: new Date(), expiresAt: null } },
    ).exec();
    if (selected.modifiedCount !== 1) {
      await this.requests.updateOne(
        { _id: targetRequest._id, selectedAssignmentId: assignment._id, status: 'assigned' },
        { $set: { status: priorStatus }, $unset: {
          selectedAssignmentId: 1, agreedAmountMinor: 1, agreedCurrencyCode: 1, agreedUnitCode: 1, agreedAt: 1,
        } },
      ).exec();
      throw new ConflictException('پیشنهاد انتخاب‌شده هم‌زمان تغییر کرده است؛ دوباره تلاش کنید.');
    }

    await this.cancelCompetingAssignments(targetRequest._id, assignment._id);
    return {
      request: await this.requests.findById(targetRequest._id).lean().exec(),
      assignment: await this.assignments.findById(assignment._id).lean().exec(),
      duplicate: false,
    };
  }

  private async cancelCompetingAssignments(requestId: Types.ObjectId, selectedAssignmentId: Types.ObjectId) {
    const alternatives = await this.assignments.find({
      requestId,
      _id: { $ne: selectedAssignmentId },
      status: { $in: ACTIVE_ASSIGNMENT_STATES },
    }).select('_id providerProfileId').lean().exec();
    for (const alternative of alternatives) {
      const cancelled = await this.assignments.updateOne(
        { _id: alternative._id, status: { $in: ACTIVE_ASSIGNMENT_STATES } },
        { $set: { status: 'cancelled' } },
      ).exec();
      if (cancelled.modifiedCount === 1) await this.releaseProviderCapacity(alternative.providerProfileId);
    }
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
    const assignment = await this.assignments.findOne({
      _id: assignmentId,
      providerProfileId: { $in: profiles.map(profile => profile._id) },
    }).lean().exec();
    if (!assignment) throw new NotFoundException('مأموریت برای این ارائه‌دهنده پیدا نشد.');
    const request = await this.requests.findOne({
      _id: assignment.requestId,
      selectedAssignmentId: assignment._id,
      status: 'assigned',
    }).lean().exec();
    if (!request) throw new ConflictException('تا زمانی که پیشنهاد قیمت توسط درخواست‌دهنده انتخاب نشده باشد، شروع مأموریت مجاز نیست.');

    const set: any = { status: input.status, providerNote: input.providerNote?.trim() };
    if (input.status === 'in_progress') set.startedAt = new Date();
    if (input.status === 'completed') set.completedAt = new Date();
    const updated = await this.assignments.findOneAndUpdate(
      { _id: assignmentId, providerProfileId: { $in: profiles.map(profile => profile._id) }, status: expectedStatus },
      { $set: set, ...(proofs.length ? { $push: { proofs: { $each: proofs } } } : {}) },
      { new: true },
    ).exec();
    if (!updated) throw new ConflictException('وضعیت مأموریت تغییر کرده است؛ اطلاعات را تازه‌سازی کنید.');
    if (input.status === 'completed') {
      await this.requests.updateOne(
        { _id: request._id, selectedAssignmentId: updated._id, status: 'assigned' },
        { $set: { status: 'completed' } },
      ).exec();
      await this.releaseProviderCapacity(updated.providerProfileId);
    }
    return updated;
  }

  async getRequest(id: string, requesterOrganizationId: string) {
    if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(requesterOrganizationId)) throw new BadRequestException('شناسه درخواست یا سازمان معتبر نیست.');
    const request = await this.requests.findOne({ _id: id, requesterOrganizationId }).lean().exec();
    if (!request) throw new NotFoundException('درخواست خدمت پیدا نشد.');
    const proposals = await this.assignments.find({ requestId: request._id })
      .select('providerProfileId status quotedAmountMinor quoteCurrencyCode quoteUnitCode quoteNote quoteSubmittedAt quoteExpiresAt selectedAt')
      .populate('providerProfileId', 'displayName providerKind serviceTypes serviceAreas')
      .sort({ quoteSubmittedAt: -1, createdAt: 1 }).lean().exec();
    return { ...request, proposals };
  }
}
