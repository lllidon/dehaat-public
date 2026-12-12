export function convertMinorUnits(amountMinor:number,numerator:number,denominator:number):number {
 if(!Number.isSafeInteger(amountMinor)||amountMinor<=0)throw new Error('amountMinor must be a positive safe integer.');
 if(!Number.isSafeInteger(numerator)||numerator<=0||!Number.isSafeInteger(denominator)||denominator<=0)throw new Error('Exchange rate must be a positive rational number.');
 const converted=(BigInt(amountMinor)*BigInt(numerator))/BigInt(denominator);
 if(converted<=0n||converted>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('Converted amount is outside supported precision.');
 return Number(converted);
}
