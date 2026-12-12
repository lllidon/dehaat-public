export interface JalaliOrderPeriod {
  year: number;
  year2: string;
  month: string;
}

export function getJalaliOrderPeriod(
  date: Date = new Date(),
  timeZone = 'Asia/Tehran',
): JalaliOrderPeriod {
  if (Number.isNaN(date.getTime())) {
    throw new Error('A valid date is required to generate an order number.');
  }

  const parts = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(date);

  const year = Number(parts.find((part) => part.type === 'year')?.value);
  const month = parts.find((part) => part.type === 'month')?.value ?? '';

  if (!Number.isInteger(year) || !/^\d{2}$/.test(month) || Number(month) < 1 || Number(month) > 12) {
    throw new Error('The Jalali calendar period could not be resolved.');
  }

  return {
    year,
    year2: String(year % 100).padStart(2, '0'),
    month,
  };
}

export function formatDehaatOrderCode(
  year2: string,
  month: string,
  sequence: number,
  prefix = 'D',
): string {
  if (!/^\d{2}$/.test(year2) || !/^(0[1-9]|1[0-2])$/.test(month)) {
    throw new Error('The order year and month must use two digits.');
  }
  if (!/^[A-Z]$/.test(prefix)) {
    throw new Error('The order prefix must be one uppercase letter.');
  }
  if (!Number.isSafeInteger(sequence) || sequence < 1 || sequence > 999999) {
    throw new Error('The monthly order sequence must be between 1 and 999999.');
  }
  return prefix + year2 + month + String(sequence).padStart(6, '0');
}
