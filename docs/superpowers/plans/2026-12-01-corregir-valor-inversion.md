# Corregir un valor desde «Anotar valor» — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que la hoja «Anotar valor» muestre los valores anotados de la inversión elegida y permita corregir (lápiz) o borrar (tachito) cada uno.

**Architecture:** solo cliente. Las derivaciones (filas de la lista, borrador de una corrección, texto de la confirmación) son funciones puras en `client/src/investmentForms.ts`. El modo corrección vive en `useInvestmentValueForm`; el borrado con confirmación, en un hook nuevo `useValuationDeletion`. `InvestmentValueSheet` solo dibuja y conecta eventos. El server ya pisa una valuación con la misma fecha (`PATCH /net-worth/assets/:id`) y la borra (`DELETE /net-worth/assets/:id/valuations/:fecha`, 409 si es la única).

**Tech Stack:** React 18 + MUI, TanStack Query, Vitest + Testing Library, Bun.

**Spec:** `docs/superpowers/specs/2026-12-01-corregir-valor-inversion-design.md`

## Global Constraints

- Sin comentarios en el código; componentes `const X = ({ ... }) => ...` con props destructuradas en la firma e interfaces para las props; sin `any`.
- Lógica de negocio fuera de los componentes: funciones puras con su spec en `investmentForms.test.ts`.
- Textos exactos: «Valores anotados», «Corregir valor del <fecha>», «Cancelar», «Borrar valor» (título de la confirmación), «Borrar» (botón), «¿Borrar el valor del <fecha> (<monto>)?».
- `aria-label` de los botones de fila: `corregir valor del <fecha>` y `borrar valor del <fecha>`.
- La hoja sigue titulada «Anotar valor»; corrigiendo, la fecha queda deshabilitada.
- No se toca el server, «Anotar aporte» ni «Editar activo».
- Tests de cliente con varios renders: `afterEach(() => cleanup())` (ya está en `InvestmentValueSheet.test.tsx`).
- Correr tests dentro del worktree: `bunx vitest run <archivo>`; typecheck: `bun run typecheck`.

## Review Focus

- Cambiar la fecha mientras se corrige: no se puede (campo deshabilitado), así no queda el valor mal cargado más uno nuevo. Test en Task 2.
- Elegir otra inversión mientras se corrige: sale de la corrección y la fecha vuelve a hoy. Test en Task 2.
- Cancelar la confirmación de borrado: no se manda ningún DELETE. Test en Task 3.
- El server rechaza el borrado (409 u otro error): el mensaje se ve en la hoja y la hoja no se cierra. Test en Task 3.
- Borrar el valor que se está corrigiendo: el formulario vuelve a «nuevo» (sin «Corregir valor del…», fecha habilitada en hoy). Test en Task 3.

---

### Task 1: Derivaciones de la lista en el dominio

**Files:**
- Modify: `client/src/investmentForms.ts`
- Test: `client/src/investmentForms.test.ts`

**Interfaces:**
- Produces:
  - `interface ValuationRow { fecha: string; monto: number; borrable: boolean }`
  - `valuationRows(assets: ManualAssetDTO[], assetId: string): ValuationRow[]` — del más nuevo al más viejo (usar `valuationsNewestFirst` de `netWorth.ts`); `borrable` es `false` si la inversión tiene una sola valuación; `[]` si no se encuentra la inversión.
  - `correctionDraft(assetId: string, valuacion: AssetValuationDTO): ValueDraft` — `valor` con `formatMoneyInput`.
  - `correctionTitle(fecha: string): string` → `Corregir valor del ${fecha}`.
  - `deleteValuationMessage(valuacion: AssetValuationDTO, moneda: Currency): string` → `¿Borrar el valor del ${fecha} (${formatMoney(monto, moneda)})?`.

- [ ] **Step 1: Escribir los tests que fallan** (agregar a `investmentForms.test.ts`; importar `shown` de `./testing/investmentFixtures.js`)

```ts
describe("valuationRows", () => {
  it("lista los valores de la inversión del más nuevo al más viejo", () => {
    expect(valuationRows([BONOS, BINANCE], "a-bonos")).toEqual([
      { fecha: "2026-11-30", monto: 1800000, borrable: true },
      { fecha: "2026-01-01", monto: 1000000, borrable: true },
    ]);
  });

  it("no deja borrar la única valuación", () => {
    const unica = { ...BONOS, valuaciones: [{ fecha: "2026-01-01", monto: 1000000 }] };
    expect(valuationRows([unica], "a-bonos")).toEqual([{ fecha: "2026-01-01", monto: 1000000, borrable: false }]);
  });

  it("sin inversión elegida no hay filas", () => {
    expect(valuationRows([BONOS], "")).toEqual([]);
  });
});

describe("correctionDraft", () => {
  it("carga la fecha y el monto del valor a corregir", () => {
    expect(correctionDraft("a-bonos", { fecha: "2026-01-01", monto: 1000000 })).toEqual({
      assetId: "a-bonos", fecha: "2026-01-01", valor: "1.000.000",
    });
  });
});

describe("textos de la corrección y el borrado", () => {
  it("nombra la fecha y el monto", () => {
    expect(correctionTitle("2026-01-01")).toBe("Corregir valor del 2026-01-01");
    expect(shown(deleteValuationMessage({ fecha: "2026-11-30", monto: 1800000 }, "ARS")))
      .toBe("¿Borrar el valor del 2026-11-30 ($ 1.800.000)?");
  });
});
```

- [ ] **Step 2: Correrlos y ver que fallan**

Run: `bunx vitest run client/src/investmentForms.test.ts`
Expected: FAIL, `valuationRows` / `correctionDraft` / `correctionTitle` / `deleteValuationMessage` no exportados.

- [ ] **Step 3: Implementar las cuatro funciones y `ValuationRow` en `client/src/investmentForms.ts`**

- [ ] **Step 4: Correr los tests y ver que pasan**

Run: `bunx vitest run client/src/investmentForms.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add client/src/investmentForms.ts client/src/investmentForms.test.ts
git commit -m "feat(client): filas y textos para corregir valores de una inversión"
```

### Task 2: Lista de valores y corrección con el lápiz

**Files:**
- Modify: `client/src/components/useInvestmentValueForm.ts`
- Modify: `client/src/components/InvestmentValueSheet.tsx`
- Test: `client/src/components/InvestmentValueSheet.test.tsx`

**Interfaces:**
- Consumes: `valuationRows`, `correctionDraft`, `correctionTitle`, `ValuationRow` (Task 1).
- Produces (en `InvestmentValueFormState`):
  - `valuaciones: ValuationRow[]` — `valuationRows(assets, draft.assetId)`.
  - `corrigiendo: string | null` — fecha del valor que se corrige.
  - `startCorrection: (fecha: string) => void` — pone `correctionDraft(...)` y `corrigiendo = fecha`.
  - `cancelCorrection: () => void` — vuelve a `valueDraftFrom(assets, today, draft.assetId)` y `corrigiendo = null`.
  - `setAssetId` también deja `corrigiendo = null`.

- [ ] **Step 1: Escribir los tests que fallan** (en `InvestmentValueSheet.test.tsx`, con el `fetch` mockeado del archivo)

```ts
it("lista los valores anotados del más nuevo al más viejo", () => {
  renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
  const items = within(screen.getByRole("list", { name: "valores anotados" })).getAllByRole("listitem");
  expect(items.map((item) => shown(item.textContent ?? ""))).toEqual([
    expect.stringContaining("2026-11-30 · $ 1.800.000"),
    expect.stringContaining("2026-01-01 · $ 1.000.000"),
  ]);
});

it("sin inversión elegida no muestra la lista", () => {
  renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} today={TODAY} onClose={vi.fn()} />);
  expect(screen.queryByRole("list", { name: "valores anotados" })).not.toBeInTheDocument();
});

it("corrige un valor anotado con su misma fecha", async () => {
  const onClose = vi.fn();
  renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={onClose} />);
  const sheet = screen.getByRole("dialog", { name: "Anotar valor" });
  await userEvent.click(within(sheet).getByRole("button", { name: "corregir valor del 2026-01-01" }));
  expect(within(sheet).getByText("Corregir valor del 2026-01-01")).toBeInTheDocument();
  expect(within(sheet).getByLabelText("Fecha")).toHaveValue("2026-01-01");
  expect(within(sheet).getByLabelText("Fecha")).toBeDisabled();
  const value = within(sheet).getByRole("textbox", { name: "Valor en pesos" });
  expect(value).toHaveValue("1.000.000");
  await userEvent.clear(value);
  await userEvent.type(value, "1.100.000");
  await userEvent.click(within(sheet).getByRole("button", { name: "Guardar" }));
  const [url, init] = vi.mocked(fetch).mock.calls[0];
  expect(String(url)).toBe("/api/net-worth/assets/a-bonos");
  expect(JSON.parse(String(init?.body))).toEqual({ valuacion: { fecha: "2026-01-01", monto: 1100000 } });
  await waitFor(() => expect(onClose).toHaveBeenCalled());
});

it("cancelar vuelve a anotar un valor nuevo", async () => {
  renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
  const sheet = screen.getByRole("dialog", { name: "Anotar valor" });
  await userEvent.click(within(sheet).getByRole("button", { name: "corregir valor del 2026-01-01" }));
  await userEvent.click(within(sheet).getByRole("button", { name: "Cancelar" }));
  expect(within(sheet).queryByText("Corregir valor del 2026-01-01")).not.toBeInTheDocument();
  expect(within(sheet).getByLabelText("Fecha")).toHaveValue(TODAY);
  expect(within(sheet).getByLabelText("Fecha")).toBeEnabled();
  expect(within(sheet).getByRole("textbox", { name: "Valor en pesos" })).toHaveValue("1.800.000");
});

it("elegir otra inversión sale de la corrección", async () => {
  renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
  const sheet = screen.getByRole("dialog", { name: "Anotar valor" });
  await userEvent.click(within(sheet).getByRole("button", { name: "corregir valor del 2026-01-01" }));
  await userEvent.click(within(sheet).getByRole("combobox", { name: "Inversión" }));
  await userEvent.click(await screen.findByRole("option", { name: "Binance · Cripto · USD" }));
  expect(within(sheet).queryByText(/Corregir valor del/)).not.toBeInTheDocument();
  expect(within(sheet).getByLabelText("Fecha")).toHaveValue(TODAY);
  expect(within(sheet).getByLabelText("Fecha")).toBeEnabled();
});
```

- [ ] **Step 2: Correrlos y ver que fallan**

Run: `bunx vitest run client/src/components/InvestmentValueSheet.test.tsx`
Expected: FAIL, no existe la lista «valores anotados» ni el botón «corregir valor del 2026-01-01».

- [ ] **Step 3: Agregar `valuaciones`, `corrigiendo`, `startCorrection` y `cancelCorrection` a `useInvestmentValueForm`**

- [ ] **Step 4: Dibujar la lista y el modo corrección en `InvestmentValueSheet.tsx`**

Subcomponente `ValuationList` con props `{ rows: ValuationRow[]; currency: Currency; onCorrect: (fecha: string) => void }`, debajo del botón Guardar: `Typography variant="subtitle2"` «Valores anotados» y `List dense disablePadding aria-label="valores anotados"`, filas `${fecha} · ${formatMoney(monto, currency)}` con `IconButton` + `EditOutlined` (`iconTapTargetSx`), como `ValuationHistory` en `ManualAssetEditor.tsx`. No se dibuja si `rows` está vacío. Corrigiendo: `Typography variant="subtitle2"` con `correctionTitle(corrigiendo)` arriba de los campos, `disabled` en Fecha y un `Button variant="outlined"` «Cancelar» al lado de «Guardar» (en un `Box` con `display: "flex", gap: 1`).

- [ ] **Step 5: Correr los tests y ver que pasan**

Run: `bunx vitest run client/src/components/InvestmentValueSheet.test.tsx`
Expected: PASS, incluidos los dos tests que ya estaban.

- [ ] **Step 6: Commit**

```bash
git add client/src/components/useInvestmentValueForm.ts client/src/components/InvestmentValueSheet.tsx client/src/components/InvestmentValueSheet.test.tsx
git commit -m "feat(client): corregir un valor anotado desde la hoja de valores"
```

### Task 3: Borrar un valor con confirmación

**Files:**
- Create: `client/src/components/useValuationDeletion.ts`
- Modify: `client/src/components/InvestmentValueSheet.tsx`
- Test: `client/src/components/InvestmentValueSheet.test.tsx`

**Interfaces:**
- Consumes: `deleteValuationMessage`, `ValuationRow.borrable` (Task 1); `corrigiendo`, `cancelCorrection` (Task 2); `useDeleteAssetValuation` de `api/hooks.ts`; `ConfirmDialog`.
- Produces: `useValuationDeletion(assetId: string, onConfirm: (fecha: string) => void): ValuationDeletionState` con
  `{ pendingFecha: string | null; error: Error | null; askDelete: (fecha: string) => void; cancelDelete: () => void; confirmDelete: () => void }`.
  `confirmDelete` llama a `onConfirm(pendingFecha)`, manda `mutate({ id: assetId, fecha })` y limpia `pendingFecha`. La hoja le pasa un `onConfirm` que hace `cancelCorrection()` cuando la fecha es la de `corrigiendo`.

- [ ] **Step 1: Escribir los tests que fallan** (agregar un helper `respond(status, body)` que reemplace el mock de `fetch` para un test)

```ts
it("borra un valor después de confirmar y la hoja sigue abierta", async () => {
  const onClose = vi.fn();
  renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={onClose} />);
  await userEvent.click(screen.getByRole("button", { name: "borrar valor del 2026-01-01" }));
  const confirm = screen.getByRole("dialog", { name: "Borrar valor" });
  expect(shown(confirm.textContent ?? "")).toContain("¿Borrar el valor del 2026-01-01 ($ 1.000.000)?");
  await userEvent.click(within(confirm).getByRole("button", { name: "Borrar" }));
  const [url, init] = vi.mocked(fetch).mock.calls[0];
  expect(String(url)).toBe("/api/net-worth/assets/a-bonos/valuations/2026-01-01");
  expect(init?.method).toBe("DELETE");
  expect(onClose).not.toHaveBeenCalled();
});

it("cancelar la confirmación no borra nada", async () => {
  renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
  await userEvent.click(screen.getByRole("button", { name: "borrar valor del 2026-01-01" }));
  await userEvent.click(within(screen.getByRole("dialog", { name: "Borrar valor" })).getByRole("button", { name: "Cancelar" }));
  expect(fetch).not.toHaveBeenCalled();
});

it("muestra el error si el server no deja borrar", async () => {
  respond(409, { error: "No se puede borrar la única valuación: borrá el activo" });
  renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
  await userEvent.click(screen.getByRole("button", { name: "borrar valor del 2026-01-01" }));
  await userEvent.click(within(screen.getByRole("dialog", { name: "Borrar valor" })).getByRole("button", { name: "Borrar" }));
  expect(await screen.findByText("No se puede borrar la única valuación: borrá el activo")).toBeInTheDocument();
});

it("con un solo valor no hay tachito pero sí lápiz", () => {
  const unica = { ...BONOS, valuaciones: [{ fecha: "2026-01-01", monto: 1000000 }] };
  renderWithProviders(<InvestmentValueSheet open assets={[unica]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
  expect(screen.queryByRole("button", { name: "borrar valor del 2026-01-01" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "corregir valor del 2026-01-01" })).toBeInTheDocument();
});

it("borrar el valor que se corrige vuelve a anotar uno nuevo", async () => {
  renderWithProviders(<InvestmentValueSheet open assets={[BONOS, BINANCE]} assetId="a-bonos" today={TODAY} onClose={vi.fn()} />);
  await userEvent.click(screen.getByRole("button", { name: "corregir valor del 2026-01-01" }));
  await userEvent.click(screen.getByRole("button", { name: "borrar valor del 2026-01-01" }));
  await userEvent.click(within(screen.getByRole("dialog", { name: "Borrar valor" })).getByRole("button", { name: "Borrar" }));
  const sheet = screen.getByRole("dialog", { name: "Anotar valor" });
  expect(within(sheet).queryByText(/Corregir valor del/)).not.toBeInTheDocument();
  expect(within(sheet).getByLabelText("Fecha")).toHaveValue(TODAY);
  expect(within(sheet).getByLabelText("Fecha")).toBeEnabled();
});
```

- [ ] **Step 2: Correrlos y ver que fallan**

Run: `bunx vitest run client/src/components/InvestmentValueSheet.test.tsx`
Expected: FAIL, no existe el botón «borrar valor del 2026-01-01».

- [ ] **Step 3: Crear `useValuationDeletion` en `client/src/components/useValuationDeletion.ts`**

- [ ] **Step 4: Conectar el tachito y la confirmación en `InvestmentValueSheet.tsx`**

`ValuationList` suma `onDelete: (fecha: string) => void` y dibuja el `IconButton` + `DeleteOutline` solo si `borrable`. `ConfirmDialog` con `title="Borrar valor"`, `confirmLabel="Borrar"` y `deleteValuationMessage(fila, currency)` de la fila pendiente. El `Alert` de error muestra el de guardar o el de borrar.

- [ ] **Step 5: Correr los tests y ver que pasan**

Run: `bunx vitest run client/src/components/InvestmentValueSheet.test.tsx client/src/investmentForms.test.ts client/src/pages/InvestmentsPage.test.tsx`
Expected: PASS

- [ ] **Step 6: Typecheck y suite completa del cliente**

Run: `bun run typecheck && bunx vitest run client`
Expected: sin errores de tipos; todos los tests en verde.

- [ ] **Step 7: Commit**

```bash
git add client/src/components/useValuationDeletion.ts client/src/components/InvestmentValueSheet.tsx client/src/components/InvestmentValueSheet.test.tsx
git commit -m "feat(client): borrar un valor anotado desde la hoja de valores"
```
