export const MONTHLY_PRICE_KOBO = 4_000_000;

export const formatNaira = (kobo: number) => `₦${(kobo / 100).toLocaleString('en-NG')}`;

export const MONTHLY_PRICE = formatNaira(MONTHLY_PRICE_KOBO);
