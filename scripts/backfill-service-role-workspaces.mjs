import 'dotenv/config';
import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI;
if (!uri) throw new Error('MONGODB_URI is required.');
const dbName = process.env.MONGODB_DATABASE || 'dehaat_core';
const apply = process.env.APPLY === 'true';

const roleCapabilities = {
  service_provider: [
    'service.workspace.access',
    'service.provider.access',
    'service.profile.manage',
    'service.listing.manage',
    'service.assignment.accept',
    'service.job.update',
  ],
  driver: [
    'service.workspace.access',
    'service.driver.access',
    'service.profile.manage',
    'service.assignment.accept',
    'service.job.update',
  ],
  inspector: [
    'service.workspace.access',
    'service.inspection.access',
    'service.profile.manage',
    'service.assignment.accept',
    'service.job.update',
  ],
};

await mongoose.connect(uri, { dbName });
try {
  const db = mongoose.connection.db;
  if (!db) throw new Error('MongoDB database connection is unavailable.');
  const requests = db.collection('account_upgrade_requests').find({
    status: 'approved',
    requestedRoles: { $in: Object.keys(roleCapabilities) },
  });

  let eligibleRequests = 0;
  let eligibleMembers = 0;
  let plannedGrants = 0;
  let appliedGrants = 0;
  const now = new Date();

  for await (const request of requests) {
    if (!request.memberId) continue;
    eligibleRequests += 1;
    const memberId = request.memberId;
    const reviewerId = request.reviewedBy || memberId;
    const capabilities = [...new Set((request.requestedRoles || [])
      .flatMap(role => roleCapabilities[role] || []))];
    if (!capabilities.length) continue;
    eligibleMembers += 1;
    plannedGrants += capabilities.length;

    if (!apply) continue;
    for (const capability of capabilities) {
      const filter = {
        subjectId: memberId,
        organizationId: null,
        capability,
        scopeType: 'global',
        status: 'active',
      };
      const result = await db.collection('capability_grants').updateOne(filter, {
        $setOnInsert: {
          ...filter,
          scopeId: null,
          validFrom: now,
          validUntil: null,
          grantedBy: reviewerId,
          reason: 'Backfill: approved role-specific Service workspace access',
          createdAt: now,
          updatedAt: now,
        },
      }, { upsert: true });
      if (result.upsertedCount) appliedGrants += 1;
    }
  }

  console.log(JSON.stringify({
    mode: apply ? 'apply' : 'dry-run',
    eligibleRequests,
    eligibleMembers,
    plannedGrants,
    appliedGrants,
    instruction: apply
      ? 'Approved driver, inspector and service-provider workspace grants have been reconciled.'
      : 'Review the counts, then rerun with APPLY=true to apply grants.',
  }, null, 2));
} finally {
  await mongoose.disconnect();
}
