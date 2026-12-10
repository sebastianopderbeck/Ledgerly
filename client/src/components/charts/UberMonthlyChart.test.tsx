import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { alpha } from "@mui/material/styles";
import { renderWithProviders } from "../../testing/renderWithProviders.js";
import { emulateDesktop, emulateMobile } from "../../testing/viewport.js";
import { uberMonth } from "../../testing/uberFixtures.js";
import type { UberBar } from "../../uberTrips.js";
import { UberMonthlyChart } from "./UberMonthlyChart.js";

interface StubRow {
  month: string;
}

interface StubBarProps {
  data: StubRow[];
  colors: (bar: { data: StubRow }) => string;
  onClick: (bar: { indexValue: string }) => void;
  axisBottom?: { tickValues?: string[] };
}

vi.mock("@nivo/bar", () => ({
  ResponsiveBar: ({ data, colors, onClick, axisBottom }: StubBarProps) => (
    <>
      <span data-testid="ticks">{JSON.stringify(axisBottom?.tickValues ?? null)}</span>
      <svg>
        <rect data-testid="bar-rect" />
      </svg>
      {data.map((row) => (
        <button key={row.month} type="button" data-color={colors({ data: row })} onClick={() => onClick({ indexValue: row.month })}>
          {row.month}
        </button>
      ))}
    </>
  ),
}));

const bars: UberBar[] = [
  { ...uberMonth("2026-08", 12_000), tone: "normal" },
  { ...uberMonth("2026-09", 18_000), tone: "selected" },
  { ...uberMonth("2026-10", 4_000, { partial: true }), tone: "partial" },
];

const colorOf = (month: string): string | null => screen.getByRole("button", { name: month }).getAttribute("data-color");

afterEach(() => {
  cleanup();
});

describe("UberMonthlyChart", () => {
  it("tocar una barra elige su mes", async () => {
    const onSelect = vi.fn();
    renderWithProviders(<UberMonthlyChart bars={bars} onSelect={onSelect} />);
    await userEvent.click(screen.getByRole("button", { name: "2026-08" }));
    expect(onSelect).toHaveBeenCalledWith("2026-08");
  });

  it("la elegida va con el color principal y la parcial más tenue que las demás", () => {
    renderWithProviders(<UberMonthlyChart bars={bars} onSelect={vi.fn()} />);
    const selected = colorOf("2026-09") ?? "";
    expect(selected).not.toBe("");
    expect(colorOf("2026-08")).toBe(alpha(selected, 0.35));
    expect(colorOf("2026-10")).toBe(alpha(selected, 0.15));
  });

  it("en el celular no amontona los meses del eje", () => {
    emulateMobile();
    const year = Array.from({ length: 12 }, (_, index) => ({ ...uberMonth(`2026-${String(index + 1).padStart(2, "0")}`, 1_000), tone: "normal" as const }));
    renderWithProviders(<UberMonthlyChart bars={year} onSelect={vi.fn()} />);
    const ticks: unknown = JSON.parse(screen.getByTestId("ticks").textContent ?? "null");
    expect(Array.isArray(ticks) && ticks.length <= 6).toBe(true);
    emulateDesktop();
  });

  it("las barras muestran la mano al pasar el mouse porque se pueden tocar", () => {
    renderWithProviders(<UberMonthlyChart bars={bars} onSelect={vi.fn()} />);
    expect(getComputedStyle(screen.getByTestId("bar-rect")).cursor).toBe("pointer");
  });

  it("lleva el título Por mes", () => {
    renderWithProviders(<UberMonthlyChart bars={bars} onSelect={vi.fn()} />);
    expect(screen.getByText("Por mes")).toBeInTheDocument();
  });
});
