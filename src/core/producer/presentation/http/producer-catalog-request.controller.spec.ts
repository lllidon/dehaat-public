import { categoryInProducerScope } from './producer-catalog-request.controller';
describe('producer catalog scope', () => {
  const allowed = new Set(['FRUIT']);
  const roots = new Set(['root']);
  it('allows an explicitly authorized category', () => expect(categoryInProducerScope({ code: 'fruit' }, allowed, roots)).toBe(true));
  it('allows a descendant of an authorized root', () => expect(categoryInProducerScope({ code: 'APPLE', ancestorIds: ['root'] }, allowed, roots)).toBe(true));
  it('denies unrelated categories', () => expect(categoryInProducerScope({ code: 'DAIRY', ancestorIds: ['other'] }, allowed, roots)).toBe(false));
});

import { validateCatalogProductAttributes } from '../../../catalog/domain/product-attribute-validation';
describe('producer request attribute validation', () => {
  const definition = {key:'variety',label:'Variety',type:'select',options:['A','B'],required:true,isVariantAxis:false};
  it('rejects missing required master attributes', () => expect(() => validateCatalogProductAttributes([definition], [], true, false, true)).toThrow());
  it('rejects invalid options and unknown keys', () => {
    expect(() => validateCatalogProductAttributes([definition], [{key:'variety',label:'Variety',value:'C'}], true,false,true)).toThrow();
    expect(() => validateCatalogProductAttributes([definition], [{key:'unknown',label:'Unknown',value:'A'}], true,false,true)).toThrow();
  });
  it('normalizes submitted labels to the reference definition', () => expect(validateCatalogProductAttributes([definition], [{key:'variety',label:'Other',value:'A'}],true,false,true)[0].label).toBe('Variety'));
});
