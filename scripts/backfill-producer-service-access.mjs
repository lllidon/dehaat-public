import 'dotenv/config';
import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI;
if (!uri) throw new Error('MONGODB_URI is required.');
const dbName = process.env.MONGODB_DATABASE || 'dehaat_core';
const apply = process.env.APPLY === 'true';

await mongoose.connect(uri, { dbName });
try {
  const db = mongoose.connection.db;
  if (!db) throw new Error('MongoDB database connection is unavailable.');

  const producerRole = await db.collection('roles').findOne({ code: 'producer', isActive: true });
  if (!producerRole) throw new Error('Active producer role was not found.');

  const now = new Date();
  const assignments = db.collection('customer_roles').find({
    roleId: producerRole._id,
    scopeType: 'self',
    status: 'active',
    $and: [
      { $or: [{ validFrom: null }, { validFrom: { $exists: false } }, { validFrom: { $lte: now } }] },
      { $or: [{ validUntil: null }, { validUntil: { $exists: false } }, { validUntil: { $gt: now } }] },
    ],
  });

  let eligibleMembers = 0;
  let eligibleOrganizations = 0;
  let plannedGrants = 0;
  let appliedGrants = 0;

  for await (const assignment of assignments) {
    const member = await db.collection('member_accounts').findOne({
      customerId: assignment.customerId,
      status: 'active',
    });
    if (!member) continue;
    eligibleMembers += 1;

    const organizations = await db.collection('organizations').find({
      ownerUserId: member._id,
      type: 'producer',
      status: 'approved',
      archivedAt: null,
    }).toArray();

    for (const organization of organizations) {
      const membership = await db.collection('organization_memberships').findOne({
        organizationId: organization._id,
        userId: member._id,
        status: 'active',
      });
      if (!membership) continue;
      eligibleOrganizations += 1;

      const grants = [
        { organizationId: null, capability: 'service.workspace.access', scopeType: 'global', scopeId: null },
        { organizationId: null, capability: 'service.producer.access', scopeType: 'global', scopeId: null },
        { organizationId: organization._id, capability: 'service.profile.manage', scopeType: 'organization', scopeId: String(organization._id) },
        { organizationId: organization._id, capability: 'service.listing.manage', scopeType: 'organization', scopeId: String(organization._id) },
      ];
      plannedGrants += grants.length;

      if (!apply) continue;
      const grantedBy = organization.approvedBy || member._id;
      for (const grant of grants) {
        const filter = {
          subjectId: member._id,
          organizationId: grant.organizationId,
          capability: grant.capability,
          scopeType: grant.scopeType,
          status: 'active',
        };
        const result = await db.collection('capability_grants').updateOne(filter, {
          $setOnInsert: {
            ...filter,
            scopeId: grant.scopeId,
            validFrom: new Date(),
            validUntil: null,
            grantedBy,
            reason: 'Backfill: approved producer access to the Service Panel',
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        }, { upsert: true });
        if (result.upsertedCount) appliedGrants += 1;
      }
    }
  }

  console.log(JSON.stringify({
    mode: apply ? 'apply' : 'dry-run',
    eligibleMembers,
    eligibleOrganizations,
    plannedGrants,
    appliedGrants,
    instruction: apply ? 'Producer Service Panel grants have been reconciled.' : 'Review the counts, then rerun with APPLY=true to apply grants.',
  }, null, 2));
} finally {
  await mongoose.disconnect();
}
