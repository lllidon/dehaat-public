import { ownedProducerOrganizationIds } from './producer-owner-scope';
const memberId='507f1f77bcf86cd799439011';
const organizationId='507f1f77bcf86cd799439012';
describe('producer owner scope',()=>{
  it('requires active owner membership and approved producer organization owned by the same member',async()=>{
    const membershipFind=jest.fn().mockReturnValue({toArray:async()=>[{organizationId}]});
    const organizationFind=jest.fn().mockReturnValue({toArray:async()=>[{_id:organizationId}]});
    const db:any={collection:(name:string)=>({find:name==='organization_memberships'?membershipFind:organizationFind})};
    expect(await ownedProducerOrganizationIds(db,memberId)).toEqual([organizationId]);
    expect(membershipFind).toHaveBeenCalledWith(expect.objectContaining({roles:'owner',status:'active'}));
    expect(organizationFind).toHaveBeenCalledWith(expect.objectContaining({type:'producer',status:'approved',archivedAt:null}));
    membershipFind.mockReturnValue({toArray:async()=>[]});
    expect(await ownedProducerOrganizationIds(db,memberId)).toEqual([]);
  });
});
