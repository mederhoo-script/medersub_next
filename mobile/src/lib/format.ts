export const naira = (value: unknown) => {
  const amount = Number(String(value ?? 0).replace(/,/g, ''));
  return `₦${Number.isFinite(amount) ? amount.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'}`;
};
export const dateTime = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' });
};
export const titleCase = (value: string) => value.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());