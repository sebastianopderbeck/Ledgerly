import { describe, it, expect, afterEach } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { renderWithProviders } from "../testing/renderWithProviders.js";
import { UberTripsList } from "./UberTripsList.js";

afterEach(() => {
  cleanup();
});

describe("UberTripsList", () => {
  it("un mes sin viajes muestra el aviso en vez de la lista vacía", () => {
    renderWithProviders(<UberTripsList title="Viajes de julio" count="0 viajes" groups={[]} emptyMessage="No hubo viajes en julio." />);
    expect(screen.getByText("No hubo viajes en julio.")).toBeInTheDocument();
  });

  it("con viajes muestra los grupos y no el aviso", () => {
    const groups = [{ key: "icbc-09", title: "Resumen ICBC · vence 05/10/2026", subtotal: 5_000, rows: [{ id: "t1", dayLabel: "Mar 15 sep", description: "UBER", amount: 5_000 }] }];
    renderWithProviders(<UberTripsList title="Viajes de septiembre" count="1 viaje" groups={groups} emptyMessage={null} />);
    expect(screen.getByRole("region", { name: "Resumen ICBC · vence 05/10/2026" })).toBeInTheDocument();
    expect(screen.queryByText(/No hubo viajes/)).not.toBeInTheDocument();
  });
});
