import type { TradingAccount } from "@ledgerly/shared";
import type { TradingCategory } from "./types.js";

const INTERNAL_TYPE_PATTERN = /transfer|copy trading|->|from application/i;

const TRADING_ACCOUNTS: TradingAccount[] = ["perp_usdt", "standard"];

const FUND_TYPES = new Map<string, TradingCategory>([
  ["Deposit", "deposito"],
  ["Withdraw", "retiro"],
]);

const TRADING_TYPES = new Map<string, TradingCategory>([
  ["Realized PnL", "trade"],
  ["Forced liquidation", "trade"],
  ["Trading fee", "comision"],
  ["Funding Fee", "funding"],
]);

const GIFT_TYPES = new Set(["Trial Fund", "Bonus Profit"]);

export const classifyRow = (
  cuenta: TradingAccount,
  tipo: string,
): TradingCategory => {
  const fundCategory = cuenta === "fund" ? FUND_TYPES.get(tipo) : undefined;
  const tradingCategory = TRADING_ACCOUNTS.includes(cuenta)
    ? TRADING_TYPES.get(tipo)
    : undefined;
  if (fundCategory) return fundCategory;
  if (tradingCategory) return tradingCategory;
  if (GIFT_TYPES.has(tipo)) return "regalo";
  if (INTERNAL_TYPE_PATTERN.test(tipo)) return "interno";
  return "desconocido";
};
