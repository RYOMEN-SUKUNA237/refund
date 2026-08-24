import type { Money, CurrencyCode } from "../providers/types";

const MINOR_UNIT_MAP: Record<CurrencyCode, number> = {
  USD: 100,
  EUR: 100,
  GBP: 100,
  CAD: 100,
  AUD: 100,
  XAF: 1,
};

const LOCALE_MAP: Record<CurrencyCode, string> = {
  USD: "en-US",
  EUR: "fr-FR",
  GBP: "en-GB",
  CAD: "en-CA",
  AUD: "en-AU",
  XAF: "fr-CM",
};

export function formatMoney(money: Money, options?: Intl.NumberFormatOptions): string {
  const divisor = MINOR_UNIT_MAP[money.currency];
  const value = money.amountMinor / divisor;
  return new Intl.NumberFormat(LOCALE_MAP[money.currency], {
    style: "currency",
    currency: money.currency,
    minimumFractionDigits: divisor === 1 ? 0 : 2,
    maximumFractionDigits: divisor === 1 ? 0 : 2,
    ...options,
  }).format(value);
}

export function formatMinorUnits(amountMinor: number, currency: CurrencyCode): string {
  return formatMoney({ amountMinor, currency });
}

/** Axis-tick money: "$1.5K", "$12K". Never collapses two ticks to one label. */
export function formatMinorCompact(amountMinor: number, currency: CurrencyCode): string {
  const divisor = MINOR_UNIT_MAP[currency];
  return new Intl.NumberFormat(LOCALE_MAP[currency], {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(amountMinor / divisor);
}

export function minorToDecimal(amountMinor: number, currency: CurrencyCode): number {
  return amountMinor / MINOR_UNIT_MAP[currency];
}

export function decimalToMinor(amount: number, currency: CurrencyCode): number {
  return Math.round(amount * MINOR_UNIT_MAP[currency]);
}
