import { Connection, Types } from 'mongoose';

// Only a verified active owner can spend the producer organization's funds.
export async function ownedProducerOrganizationIds(db: Connection, memberId: string): Promise<string[]> {
  if (!Types.ObjectId.isValid(memberId)) return [];
  const userId = new Types.ObjectId(memberId);
  const memberships = await db.collection('organization_memberships').find({
    userId, status: 'active', roles: 'owner',
    $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
  }).toArray();
  if (!memberships.length) return [];
  const organizations = await db.collection('organizations').find({
    _id: { $in: memberships.map(row => row.organizationId) },
    ownerUserId: userId, type: 'producer', status: 'approved', archivedAt: null,
  }).toArray();
  return organizations.map(row => String(row._id));
}
