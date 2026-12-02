export function formatMoney(amount: number, currency: "ARS" | "USD"): string {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
}

export function formatMoneyCompact(amount: number, currency: "ARS" | "USD"): string {
  return new Intl.NumberFormat("es-AR", {
    style: "currency", currency, notation: "compact", maximumFractionDigits: 1,
  }).format(amount);
}

export function formatMonthLabel(value: string): string {
  const [year, monthNumber] = value.split("-").map(Number);
  const label = new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric" }).format(new Date(year, monthNumber - 1, 1));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatPercent(value: number): string {
  return `${new Intl.NumberFormat("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value)}%`;
}

export function formatSignedPercent(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  if (rounded === 0) return formatPercent(0);
  const sign = rounded > 0 ? "+" : "−";
  return `${sign}${formatPercent(Math.abs(rounded))}`;
}

export function formatUva(value: number): string {
  const formatted = new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  return `${formatted} UVA`;
}

export function formatLocalDate(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatMoneyOrDash(amount: number | null, currency: "ARS" | "USD"): string {
  return amount === null ? "—" : formatMoney(amount, currency);
}

export function formatPercentOrDash(value: number | null): string {
  return value === null ? "—" : formatPercent(value);
}

const USDT_BIG_AMOUNT = 100;

export function formatUsdt(value: number): string {
  const magnitude = Math.abs(value);
  const maximumFractionDigits = magnitude >= USDT_BIG_AMOUNT ? 0 : 2;
  const formatted = new Intl.NumberFormat("es-AR", { maximumFractionDigits }).format(magnitude);
  return value < 0 && formatted !== "0" ? `−${formatted}` : formatted;
}

export function formatSignedUsdt(value: number): string {
  const formatted = formatUsdt(Math.abs(value));
  if (formatted === "0") return formatted;
  return `${value > 0 ? "+" : "−"}${formatted}`;
}

const USDT_COMPACT_THRESHOLD = 1000;

export function formatSignedUsdtCompact(value: number): string {
  if (Math.abs(value) < USDT_COMPACT_THRESHOLD) return formatSignedUsdt(value);
  const thousands = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 }).format(Math.abs(value) / USDT_COMPACT_THRESHOLD);
  return `${value > 0 ? "+" : "−"}${thousands}k`;
}
