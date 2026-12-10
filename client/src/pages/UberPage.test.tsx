import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TransactionDTO } from "@ledgerly/shared";
import { formatMonthLabel } from "../format.js";
import { renderWithProviders } from "../testing/renderWithProviders.js";
import { statement } from "../testing/vencimientosFixtures.js";
import { uberTx } from "../testing/uberFixtures.js";
import { UberPage } from "./UberPage.js";

vi.mock("@nivo/bar", async () => ({ ResponsiveBar: (await import("../testing/nivoProbe.js")).NivoProbe }));

interface StubReply {
  status: number;
  body?: unknown;
}

const statements = [
  statement({ id: "icbc-07", issuer: "icbc", closingDate: "2026-07-24", dueDate: "2026-08-07" }),
  statement({ id: "icbc-08", issuer: "icbc", closingDate: "2026-08-24", dueDate: "2026-09-07" }),
  statement({ id: "icbc-09", issuer: "icbc", closingDate: "2026-09-21", dueDate: "2026-10-05" }),
  statement({ id: "icbc-10", issuer: "icbc", closingDate: "2026-10-26", dueDate: "2026-11-09" }),
];

const trips: TransactionDTO[] = [
  uberTx({ id: "jul", date: "2026-07-14", amount: 7_100, statementId: "icbc-07" }),
  uberTx({ id: "ago", date: "2026-08-03", amount: 6_300, statementId: "icbc-08" }),
  uberTx({ id: "sep-1", date: "2026-09-02", amount: 8_400, statementId: "icbc-09" }),
  uberTx({ id: "sep-2", date: "2026-09-15", amount: 5_200, statementId: "icbc-09" }),
  uberTx({ id: "sep-didi", date: "2026-09-18", amount: 3_700, merchant: "DIDI", statementId: "icbc-09" }),
  uberTx({ id: "sep-cabify", date: "2026-09-19", amount: 4_100, merchant: "CABIFY AR 1234ABCD", statementId: "icbc-09" }),
  uberTx({ id: "tub", date: "2026-09-10", amount: 9_900, merchant: "TUBERIAS DEL SUR", statementId: "icbc-09" }),
  uberTx({ id: "eats", date: "2026-09-11", amount: 4_400, merchant: "UBER EATS", statementId: "icbc-09" }),
  uberTx({ id: "oct", date: "2026-10-06", amount: 6_900, statementId: "icbc-10" }),
];

let transactionsReply: StubReply;
const fetchMock = vi.fn();

const respond = ({ status, body }: StubReply): Response =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const page = (items: TransactionDTO[]) => ({ items, total: items.length, page: 1, pageSize: items.length });

beforeEach(() => {
  transactionsReply = { status: 200, body: page(trips) };
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) =>
    (url.includes("/transactions") ? respond(transactionsReply) : respond({ status: 200, body: statements })));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("UberPage", () => {
  it("entra en el último mes completo con sus viajes agrupados por resumen", async () => {
    renderWithProviders(<UberPage />, { route: "/uber" });
    expect(await screen.findByText(formatMonthLabel("2026-09"))).toBeInTheDocument();
    expect(screen.getByText("Cuánto gastás en Uber, Didi y Cabify por mes y en qué resumen se cobra cada viaje.")).toBeInTheDocument();
    expect(screen.getByText("Resumen ICBC · vence 05/10/2026")).toBeInTheDocument();
    expect(screen.getByText("Viajes de septiembre")).toBeInTheDocument();
    expect(screen.getByText("DIDI")).toBeInTheDocument();
    expect(screen.getByText("CABIFY AR 1234ABCD")).toBeInTheDocument();
    expect(screen.queryByText("TUBERIAS DEL SUR")).not.toBeInTheDocument();
    expect(screen.queryByText("UBER EATS")).not.toBeInTheDocument();
  });

  it("el mes siguiente es parcial y no compara", async () => {
    renderWithProviders(<UberPage />, { route: "/uber" });
    await userEvent.click(await screen.findByRole("button", { name: "mes siguiente" }));
    expect(await screen.findByText("Parcial")).toBeInTheDocument();
    expect(screen.getByText("parcial")).toBeInTheDocument();
  });

  it("pide los movimientos de Uber, Didi y Cabify en pesos sin paginar", async () => {
    renderWithProviders(<UberPage />, { route: "/uber" });
    await screen.findByText("Viajes de septiembre");
    const url = fetchMock.mock.calls.map(([called]) => String(called)).find((called) => called.includes("/transactions")) ?? "";
    expect(url).toContain("search=uber&search=ubr&search=didi&search=cabify");
    expect(url).toContain("currency=ARS");
    expect(url).not.toContain("pageSize");
  });

  it("sin viajes muestra el aviso", async () => {
    transactionsReply = { status: 200, body: page([]) };
    renderWithProviders(<UberPage />, { route: "/uber" });
    expect(await screen.findByText("Todavía no hay viajes de Uber, Didi ni Cabify en los resúmenes importados.")).toBeInTheDocument();
  });

  it("si falla muestra el error", async () => {
    transactionsReply = { status: 500, body: { error: "boom" } };
    renderWithProviders(<UberPage />, { route: "/uber" });
    expect(await screen.findByText("No pudimos cargar los viajes.")).toBeInTheDocument();
  });
});
