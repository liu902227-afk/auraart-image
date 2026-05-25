export const MAX_MONEY_AMOUNT_CENTS = 100_000_000;

const moneyFormatter = new Intl.NumberFormat("zh-CN", {
  style: "currency",
  currency: "CNY",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

export function formatCnyFromCents(cents: number): string {
  return moneyFormatter.format(cents / 100);
}

export function parseYuanAmountToCents(value: string | number): number | null {
  const raw = String(value).trim();

  if (!/^-?\d+(\.\d{1,2})?$/.test(raw)) {
    return null;
  }

  const sign = raw.startsWith("-") ? -1 : 1;
  const normalized = sign === -1 ? raw.slice(1) : raw;
  const [yuan, cents = ""] = normalized.split(".");
  const amountCents = Number(yuan) * 100 + Number(cents.padEnd(2, "0"));

  if (!Number.isSafeInteger(amountCents)) {
    return null;
  }

  return sign * amountCents;
}
