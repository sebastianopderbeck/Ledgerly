import { describe, it, expect, afterEach } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { formatMoney } from "../format.js";
import type { FundingSummary } from "../investments.js";
import { renderWithProviders } from "../testing/renderWithProviders.js";
import { shown } from "../testing/investmentFixtures.js";
import { InvestmentFundingCard } from "./InvestmentFundingCard.js";

afterEach(cleanup);

const SUMMARY: FundingSummary = {
  ingresos: 5_800, tarjetas: 2_000, hipoteca: 1_200, otros: 800, volvioDelTrading: 0, libre: 1_800, cartera: 900,
  trading: 0, invertido: 900, porcentaje: 0.5, sinInvertir: 900, excedente: 0, meses: 2,
  notas: ["Sin octubre 2026: falta resumen Visa y recibo de sueldo", "Sin diciembre 2026: todavía no cerró"],
};

describe("InvestmentFundingCard", () => {
  it("muestra el flujo de los meses completos, cuánto se invirtió y las notas", () => {
    renderWithProviders(<InvestmentFundingCard summary={SUMMARY} />);
    expect(screen.getByText("De dónde salió la plata para invertir")).toBeInTheDocument();
    expect(screen.getByText("Meses completos de Flujo, en pesos.")).toBeInTheDocument();
    ["Ingresos", "Tarjetas de crédito", "Crédito hipotecario", "Auto, servicios y suscripciones", "Te quedó libre"]
      .forEach((label) => expect(screen.getByText(label)).toBeInTheDocument());
    expect(screen.getByText(shown(formatMoney(5_800, "ARS")))).toBeInTheDocument();
    expect(screen.getByText("Invertiste 50,0% de lo que te quedó libre")).toBeInTheDocument();
    expect(screen.getByText("A la cartera")).toBeInTheDocument();
    SUMMARY.notas.forEach((nota) => expect(screen.getByText(nota)).toBeInTheDocument());
  });

  it("muestra el trading como otra parte de lo invertido", () => {
    renderWithProviders(<InvestmentFundingCard summary={{ ...SUMMARY, trading: 300, invertido: 1_200, porcentaje: 1_200 / 1_800, sinInvertir: 600 }} />);
    expect(screen.getByText("Invertiste 66,7% de lo que te quedó libre")).toBeInTheDocument();
    expect(screen.getByText("A la cartera")).toBeInTheDocument();
    expect(screen.getByText("Al trading")).toBeInTheDocument();
    expect(screen.queryByText("Volvió del trading")).not.toBeInTheDocument();
  });

  it("si sacaste más del trading de lo que pusiste lo suma antes de lo libre", () => {
    renderWithProviders(<InvestmentFundingCard summary={{ ...SUMMARY, volvioDelTrading: 600, libre: 2_400, porcentaje: 900 / 2_400, sinInvertir: 1_500 }} />);
    expect(screen.getByText("Volvió del trading")).toBeInTheDocument();
    expect(screen.getByText(shown(`+ ${formatMoney(600, "ARS")}`))).toBeInTheDocument();
    expect(screen.queryByText("Al trading")).not.toBeInTheDocument();
  });

  it("si se aportó más de lo libre lo explica en vez de la barra", () => {
    renderWithProviders(<InvestmentFundingCard summary={{ ...SUMMARY, invertido: 2_100, porcentaje: 2_100 / 1_800, sinInvertir: 0, excedente: 300 }} />);
    expect(screen.getByText(shown(`Pusiste ${formatMoney(300, "ARS")} más de lo que te quedó libre: salió de ahorros o de antes del período`))).toBeInTheDocument();
    expect(screen.queryByText("A la cartera")).not.toBeInTheDocument();
  });

  it("sin plata libre lo dice en vez de la barra", () => {
    renderWithProviders(<InvestmentFundingCard summary={{ ...SUMMARY, libre: -200, invertido: 0, porcentaje: null, sinInvertir: 0, excedente: 0 }} />);
    expect(screen.getByText("En estos meses no te quedó plata libre.")).toBeInTheDocument();
    expect(screen.queryByText("A la cartera")).not.toBeInTheDocument();
  });

  it("sin meses completos muestra solo las notas", () => {
    renderWithProviders(<InvestmentFundingCard summary={{ ...SUMMARY, meses: 0, libre: 0, porcentaje: null, notas: ["Sin enero 2026: falta resumen Visa"] }} />);
    expect(screen.getByText("Sin enero 2026: falta resumen Visa")).toBeInTheDocument();
    expect(screen.queryByText("Ingresos")).not.toBeInTheDocument();
  });
});
