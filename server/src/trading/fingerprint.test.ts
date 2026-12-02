import { describe, expect, it } from "vitest";
import { fundCsv } from "../testing/tradingFixtures.js";
import { fingerprintRows } from "./fingerprint.js";
import { parseExportFile } from "./exportFile.js";

const ROWS = [
  {
    time: "2026-02-01 12:00:00",
    type: "From application",
    amount: 100000,
    saldo: 100000,
    asset: "VST",
  },
  {
    time: "2026-02-01 12:00:00",
    type: "From application",
    amount: 100000,
    saldo: 100000,
    asset: "VST",
  },
  { time: "2026-03-01 10:00:00", type: "Deposit", amount: 1000, saldo: 1000 },
];

const parse = (text: string) => parseExportFile("Fund_Account.csv", text).filas;

describe("fingerprintRows", () => {
  it("gives different fingerprints to identical rows of the same file", () => {
    const [first, second] = fingerprintRows("fund", parse(fundCsv(ROWS)));
    expect(first).not.toBe(second);
  });

  it("gives the same fingerprints when parsing the same text twice", () => {
    const text = fundCsv(ROWS);
    expect(fingerprintRows("fund", parse(text))).toEqual(
      fingerprintRows("fund", parse(text)),
    );
  });

  it("does not depend on the time zone the file was exported in", () => {
    const shanghai = fundCsv([
      {
        time: "2026-03-01 18:00:00",
        type: "Deposit",
        amount: 1000,
        saldo: 1000,
      },
    ]);
    const utc = fundCsv(
      [
        {
          time: "2026-03-01 10:00:00",
          type: "Deposit",
          amount: 1000,
          saldo: 1000,
        },
      ],
      "UTC",
    );
    expect(fingerprintRows("fund", parse(shanghai))).toEqual(
      fingerprintRows("fund", parse(utc)),
    );
  });

  it("depends on the account", () => {
    const filas = parse(fundCsv(ROWS));
    expect(fingerprintRows("fund", filas)).not.toEqual(
      fingerprintRows("wealth", filas),
    );
  });

  it("returns one fingerprint per row", () => {
    expect(fingerprintRows("fund", parse(fundCsv(ROWS)))).toHaveLength(3);
  });
});
