import { describe, it, expect, afterEach } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { renderWithProviders } from "../../testing/renderWithProviders.js";
import { cssFor, lastDeclaration } from "../../testing/cssFor.js";
import { ChartCard } from "./ChartCard.js";

afterEach(cleanup);

const renderCard = () => renderWithProviders(
  <ChartCard title="Evolución mensual"><div>gráfico</div></ChartCard>,
  { route: "/" },
);

const cardOf = (text: string): Element => {
  const card = screen.getByText(text).closest(".MuiCard-root");
  if (!card) throw new Error(`sin tarjeta para ${text}`);
  return card;
};

describe("ChartCard", () => {
  it("muestra el título y el gráfico", () => {
    renderCard();
    expect(screen.getByRole("heading", { name: "Evolución mensual" })).toBeInTheDocument();
    expect(screen.getByText("gráfico")).toBeInTheDocument();
  });

  it("no recorta el tooltip de los puntos del borde", () => {
    renderCard();
    expect(lastDeclaration(cssFor(cardOf("gráfico")), "overflow")).toBe("visible");
  });

  it("con el mouse encima queda por arriba de las tarjetas vecinas, así el tooltip no se esconde abajo de otro gráfico", () => {
    renderCard();
    const css = cssFor(cardOf("gráfico"));
    expect(lastDeclaration(css, "position")).toBe("relative");
    expect(css).toMatch(/:hover\{[^}]*z-index:1/);
  });
});
