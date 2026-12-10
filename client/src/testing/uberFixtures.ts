import type { Currency, Direction, Issuer, TransactionDTO, TxType } from "@ledgerly/shared";
import type { UberMonth } from "../uberTrips.js";

export interface UberTxFixture {
  id: string;
  date: string;
  amount: number;
  merchant?: string;
  direction?: Direction;
  type?: TxType;
  currency?: Currency;
  issuer?: Issuer;
  statementId?: string;
}

interface UberMonthFixture {
  trips?: number;
  partial?: boolean;
  tripsAmount?: number;
}

const CARD_LABELS: Record<Issuer, string> = { visa_signature: "Visa Signature", icbc: "ICBC" };

export const uberTx = ({
  id, date, amount, merchant = "UBER", direction = "debit", type = "purchase", currency = "ARS", issuer = "icbc",
  statementId = "icbc-09",
}: UberTxFixture): TransactionDTO => ({
  id,
  statementId,
  issuer,
  cardLabel: CARD_LABELS[issuer],
  date,
  descriptionRaw: merchant,
  merchant,
  category: "Transporte",
  categorySource: "rule",
  amount,
  currency,
  direction,
  type,
  isInstallment: false,
  installmentCurrent: null,
  installmentTotal: null,
  comprobante: null,
});

export const uberMonth = (
  month: string,
  total: number,
  { trips = 1, partial = false, tripsAmount = total }: UberMonthFixture = {},
): UberMonth => ({ month, total, trips, tripsAmount, partial });
