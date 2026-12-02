import type { TradingAccount } from "@ledgerly/shared";
import { describe, expect, it } from "vitest";
import { classifyRow } from "./classify.js";
import type { TradingCategory } from "./types.js";

const CASES: [TradingAccount, string, TradingCategory][] = [
  ["fund", "Deposit", "deposito"],
  ["fund", "Withdraw", "retiro"],
  ["perp_usdt", "Realized PnL", "trade"],
  ["standard", "Realized PnL", "trade"],
  ["perp_usdt", "Forced liquidation", "trade"],
  ["standard", "Forced liquidation", "trade"],
  ["perp_usdt", "Trading fee", "comision"],
  ["standard", "Trading fee", "comision"],
  ["perp_usdt", "Funding Fee", "funding"],
  ["standard", "Funding Fee", "funding"],
  ["perp_usdt", "Trial Fund", "regalo"],
  ["fund", "Bonus Profit", "regalo"],
  ["perp_usdt", "Transfer", "interno"],
  ["fund", "Transfer in", "interno"],
  ["fund", "Transfer out", "interno"],
  ["perp_usdt", "Copy Trading transfer", "interno"],
  ["fund", "Spot Account -> Fund Account", "interno"],
  ["fund", "Perp Futures Copy Trading funds invested", "interno"],
  ["fund", "Perp Futures Copy Trading funds increased", "interno"],
  ["fund", "Perp Futures Copy Trading funds reduced", "interno"],
  ["perp_usdt", "Perp Futures Copy Trading funds reduced", "interno"],
  ["fund", "From application", "interno"],
  [
    "fund",
    "Transfer from Fund Account to Perpetual Futures Account",
    "interno",
  ],
  [
    "perp_usdt",
    "Transfer from Fund Account to Perpetual Futures Account",
    "interno",
  ],
  ["fund", "Realized PnL", "desconocido"],
  ["fund", "Trading fee", "desconocido"],
  ["fund", "Funding Fee", "desconocido"],
  ["perp_usdt", "Deposit", "desconocido"],
  ["perp_usdt", "Withdraw", "desconocido"],
  ["perp_usdt", "Insurance Fund", "desconocido"],
  ["perp_usdt", "Something else", "desconocido"],
];

describe("classifyRow", () => {
  it.each(CASES)("%s / %s -> %s", (cuenta, tipo, categoria) => {
    expect(classifyRow(cuenta, tipo)).toBe(categoria);
  });
});
