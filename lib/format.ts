export const currencyFormatter = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: "always",
});

export const dateFormatter = new Intl.DateTimeFormat("it-IT", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatCurrencyFromCents(value: number) {
  return currencyFormatter.format(value / 100);
}

export function formatDate(value: string | Date) {
  return dateFormatter.format(new Date(value));
}

export function toDateTimeLocalValue(value: string | Date) {
  const date = new Date(value);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function formatCurrencyInput(value: string) {
  const compactValue = value.replace(/\s+/g, "");

  if (!compactValue) {
    return "";
  }

  const isNegative = compactValue.startsWith("-");
  const sanitized = compactValue.replace(/[^\d,]/g, "");

  if (isNegative && sanitized.length === 0) {
    return "-";
  }

  const hasTrailingComma = sanitized.endsWith(",");
  const [integerPartRaw = "", decimalPartRaw = ""] = sanitized.split(",", 2);

  const normalizedInteger = integerPartRaw.replace(/^0+(?=\d)/, "") || "0";
  const formattedInteger = normalizedInteger.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const formattedDecimals = decimalPartRaw.slice(0, 2);
  const sign = isNegative && sanitized.replace(/,/g, "").length > 0 ? "-" : "";

  if (hasTrailingComma && formattedDecimals.length === 0) {
    return `${sign}${formattedInteger},`;
  }

  if (sanitized.includes(",")) {
    return `${sign}${formattedInteger},${formattedDecimals}`;
  }

  return `${sign}${formattedInteger}`;
}

export function toCents(value: string | number) {
  const numericValue =
    typeof value === "number"
      ? value
      : Number.parseFloat(value.trim().replace(/\./g, "").replace(",", "."));

  if (!Number.isFinite(numericValue)) {
    return Number.NaN;
  }

  return Math.round(numericValue * 100);
}

export function fromCents(value: number) {
  return (value / 100).toFixed(2);
}

export function formatCentsForInput(value: number) {
  const sign = value < 0 ? "-" : "";
  return formatCurrencyInput(`${sign}${(Math.abs(value) / 100).toFixed(2).replace(".", ",")}`);
}
