import type { TradingAccount } from "@ledgerly/shared";
import { strToU8, zipSync } from "fflate";
import { EXPORT_FILE_NAMES } from "../trading/exportFile.js";

const BOM = "﻿";
const DEFAULT_TIME_ZONE = "Asia/Shanghai";
const FUND_UID = "90000001";

export type FundRowFixture = {
  time: string;
  type: string;
  amount: number;
  saldo: number;
  asset?: string;
  remark?: string;
  uid?: string;
};

export type FuturesRowFixture = {
  time: string;
  type: string;
  details?: string;
  amount: number;
  saldo: number;
  asset?: string;
  symbol?: string;
};

export type SpotRowFixture = {
  time: string;
  type: string;
  amount: number;
  saldo: number;
  asset?: string;
};

const escapeCell = (value: string | number): string => {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

const toCsv = (header: string[], rows: (string | number)[][]): string =>
  `${BOM}${[header, ...rows].map((row) => row.map(escapeCell).join(",")).join("\r\n")}\r\n`;

const FUND_COLUMNS = (timeZone: string) => [
  "UID",
  "type",
  "amount",
  "new_available_amount",
  "asset_name",
  `Time(${timeZone})`,
  "remark",
];
const WEALTH_COLUMNS = (timeZone: string) => [
  "UID",
  "type",
  "amount",
  "new_available_amount",
  "asset_lock_amount",
  "asset_name",
  `Time(${timeZone})`,
  "remark",
];
const SPOT_COLUMNS = (timeZone: string) => [`Time(${timeZone})`, "type", "Amount", "newAvailableAmount", "Assets"];
const FUTURES_COLUMNS = (timeZone: string) => [
  `Time(${timeZone})`,
  "type",
  "Details",
  "Amount",
  "newAvailableAmount",
  "Assets",
  "Futures",
];

export const fundCsv = (rows: FundRowFixture[], timeZone = DEFAULT_TIME_ZONE): string =>
  toCsv(
    FUND_COLUMNS(timeZone),
    rows.map((row) => [
      row.uid ?? FUND_UID,
      row.type,
      row.amount,
      row.saldo,
      row.asset ?? "USDT",
      row.time,
      row.remark ?? "",
    ]),
  );

export const futuresCsv = (rows: FuturesRowFixture[], timeZone = DEFAULT_TIME_ZONE): string =>
  toCsv(
    FUTURES_COLUMNS(timeZone),
    rows.map((row) => [
      row.time,
      row.type,
      row.details ?? "",
      row.amount,
      row.saldo,
      row.asset ?? "USDT",
      row.symbol ?? "",
    ]),
  );

export const spotCsv = (rows: SpotRowFixture[], timeZone = DEFAULT_TIME_ZONE): string =>
  toCsv(
    SPOT_COLUMNS(timeZone),
    rows.map((row) => [row.time, row.type, row.amount, row.saldo, row.asset ?? "USDT"]),
  );

const HEADERS: Record<TradingAccount, (timeZone: string) => string[]> = {
  fund: FUND_COLUMNS,
  wealth: WEALTH_COLUMNS,
  spot: SPOT_COLUMNS,
  perp_usdt: FUTURES_COLUMNS,
  standard: FUTURES_COLUMNS,
  perp_coin: FUTURES_COLUMNS,
};

export const headerOnlyCsv = (cuenta: TradingAccount, timeZone = DEFAULT_TIME_ZONE): string =>
  toCsv(HEADERS[cuenta](timeZone), []);

const FUND_OLDEST_FIRST: FundRowFixture[] = [
  { time: "2026-02-01 12:00:00", type: "From application", amount: 100000, saldo: 100000, asset: "VST" },
  { time: "2026-02-01 12:00:00", type: "From application", amount: 100000, saldo: 100000, asset: "VST" },
  { time: "2026-03-01 10:00:00", type: "Deposit", amount: 1000, saldo: 1000 },
  { time: "2026-03-01 10:00:00", type: "Transfer out", amount: -100000, saldo: 0, asset: "VST" },
  { time: "2026-03-01 10:05:00", type: "Perp Futures Copy Trading funds invested", amount: -1000, saldo: 0 },
  { time: "2026-05-01 09:01:00", type: "Withdraw", amount: -1200, saldo: 0 },
  { time: "2026-05-01 09:01:00", type: "Transfer in", amount: 1200, saldo: 1200 },
  { time: "2026-06-01 12:00:00", type: "Deposit", amount: 500, saldo: 500 },
  {
    time: "2026-06-01 12:01:00",
    type: "Transfer from Fund Account to Perpetual Futures Account",
    amount: -500,
    saldo: 0,
  },
  { time: "2026-06-12 09:00:00", type: "Transfer in", amount: 235, saldo: 235 },
  { time: "2026-06-12 09:00:00", type: "Withdraw", amount: -235, saldo: 0 },
];

const PERP_OLDEST_FIRST: FuturesRowFixture[] = [
  {
    time: "2026-05-01 09:00:00",
    type: "Copy Trading transfer",
    details: "From Perpetual Futures Copy Trading Subaccount to Perpetual Futures Account",
    amount: 1200,
    saldo: 1200,
  },
  {
    time: "2026-05-01 09:01:00",
    type: "Transfer",
    details: "From Perpetual Futures Account to Fund Account",
    amount: -1200,
    saldo: 0,
  },
  {
    time: "2026-06-01 12:01:00",
    type: "Transfer",
    details: "From Fund Account to Perpetual Futures Account",
    amount: 500,
    saldo: 500,
  },
  {
    time: "2026-06-02 08:00:00",
    type: "Trading fee",
    details: "Position opening fee",
    amount: -2,
    saldo: 498,
    symbol: "BTC-USDT",
  },
  { time: "2026-06-02 16:00:00", type: "Funding Fee", details: "Funding Fee", amount: -1, saldo: 497, symbol: "BTC-USDT" },
  { time: "2026-06-03 08:00:00", type: "Realized PnL", details: "Close Long", amount: 50, saldo: 547, symbol: "BTC-USDT" },
  {
    time: "2026-06-03 08:00:00",
    type: "Trading fee",
    details: "Position closing fee",
    amount: -2,
    saldo: 545,
    symbol: "BTC-USDT",
  },
  {
    time: "2026-06-10 08:00:00",
    type: "Forced liquidation",
    details: "Long Liquidation",
    amount: -300,
    saldo: 245,
    symbol: "SOL-USDT",
  },
  { time: "2026-06-11 08:00:00", type: "Realized PnL", details: "Close Long", amount: -20, saldo: 225, symbol: "ETH-USDT" },
  { time: "2026-06-12 08:00:00", type: "Trial Fund", details: "Trial Fund issued", amount: 10, saldo: 235 },
  {
    time: "2026-06-12 09:00:00",
    type: "Transfer",
    details: "From Perpetual Futures Account to Fund Account",
    amount: -235,
    saldo: 0,
  },
];

export const baseScenarioFiles = (): Record<string, string> => ({
  [EXPORT_FILE_NAMES.fund]: fundCsv([...FUND_OLDEST_FIRST].reverse()),
  [EXPORT_FILE_NAMES.perp_usdt]: futuresCsv([...PERP_OLDEST_FIRST].reverse()),
  [EXPORT_FILE_NAMES.spot]: headerOnlyCsv("spot"),
  [EXPORT_FILE_NAMES.standard]: headerOnlyCsv("standard"),
  [EXPORT_FILE_NAMES.perp_coin]: headerOnlyCsv("perp_coin"),
  [EXPORT_FILE_NAMES.wealth]: headerOnlyCsv("wealth"),
});

export const exportZip = (files: Record<string, string>, folder = "Transaction_History_x"): Buffer => {
  const entries = Object.fromEntries(Object.entries(files).map(([name, text]) => [`${folder}/${name}`, strToU8(text)]));
  return Buffer.from(zipSync(entries));
};
