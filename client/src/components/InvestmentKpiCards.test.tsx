import { describe, it, expect, afterEach } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { formatMoney } from "../format.js";
import { renderWithProviders } from "../testing/renderWithProviders.js";
import { bridge, money, shown } from "../testing/investmentFixtures.js";
import { InvestmentKpiCards } from "./InvestmentKpiCards.js";

afterEach(cleanup);

describe("InvestmentKpiCards", () => {
  it("muestra los cuatro pasos del puente y compara el rendimiento con el IPC en pesos", () => {
    renderWithProviders(<InvestmentKpiCards total={bridge()} currency="ARS" inflacion={21} />);
    ["Empezaste con", "Pusiste en el período", "Ganó el mercado", "Tenés hoy"].forEach((label) => {
      expect(screen.getByText(label)).toBeInTheDocument();
    });
    expect(screen.getByText("+20,0% · IPC del período 21,0%")).toBeInTheDocument();
    expect(screen.getByText(shown(`≈ ${formatMoney(1800, "USD")}`))).toBeInTheDocument();
  });

  it("en dólares no menciona el IPC", () => {
    renderWithProviders(<InvestmentKpiCards total={bridge()} currency="USD" inflacion={21} />);
    expect(screen.getByText("−15,0%")).toBeInTheDocument();
  });

  it("avisa lo aportado que todavía no tiene valor", () => {
    renderWithProviders(<InvestmentKpiCards total={bridge({ sinValuar: money(500_000) })} currency="ARS" inflacion={null} />);
    expect(screen.getByText(shown(`+ ${formatMoney(500_000, "ARS")} todavía sin valuar`))).toBeInTheDocument();
  });
});
