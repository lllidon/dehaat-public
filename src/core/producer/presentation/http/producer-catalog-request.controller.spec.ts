import { categoryInProducerScope } from './producer-catalog-request.controller';
describe('producer catalog scope', () => {
  const allowed = new Set(['FRUIT']);
  const roots = new Set(['root']);
  it('allows an explicitly authorized category', () => expect(categoryInProducerScope({ code: 'fruit' }, allowed, roots)).toBe(true));
  it('allows a descendant of an authorized root', () => expect(categoryInProducerScope({ code: 'APPLE', ancestorIds: ['root'] }, allowed, roots)).toBe(true));
  it('denies unrelated categories', () => expect(categoryInProducerScope({ code: 'DAIRY', ancestorIds: ['other'] }, allowed, roots)).toBe(false));
});
