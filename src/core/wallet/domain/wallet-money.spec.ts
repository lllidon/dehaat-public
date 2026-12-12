import { convertMinorUnits } from './wallet-money';
describe('convertMinorUnits',()=>{
 it('uses exact integer arithmetic for fractional exchange rates',()=>{expect(convertMinorUnits(12345,1,10)).toBe(1234);expect(convertMinorUnits(12345,10,1)).toBe(123450);});
 it('floors fractional minor units deterministically',()=>{expect(convertMinorUnits(5,1,2)).toBe(2);});
 it('rejects invalid amounts and rates',()=>{expect(()=>convertMinorUnits(0,1,1)).toThrow();expect(()=>convertMinorUnits(10,0,1)).toThrow();expect(()=>convertMinorUnits(1,1,100)).toThrow();});
 it('rejects unsafe conversion results',()=>{expect(()=>convertMinorUnits(Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER,1)).toThrow();});
});
