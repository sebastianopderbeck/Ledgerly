# Inversiones Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una solapa **Inversiones** en Patrimonio que muestra el puente del período (con cuánto empezaste, cuánto pusiste, cuánto rindió, cuánto tenés hoy) por clase (bonos, acciones, cripto), en pesos y dólares MEP, junto con lo que quedó libre según Flujo.

**Architecture:** Los activos manuales de tipo `inversion` suman `clase` y `movimientos` (aportes y retiros). Un módulo puro del servidor (`stats/investments.ts`) arma el puente con el MEP de cada fecha y lo sirve `GET /api/net-worth/investments`. El cliente cruza ese puente con `useCashFlow` en su capa de dominio (`client/src/investments.ts`) y la página solo dibuja.

**Tech Stack:** TypeScript, zod (`shared`), Express + Mongoose (`server`), React 18 + MUI 6 + nivo + react-query (`client`), Vitest + Testing Library + supertest + mongodb-memory-server.

**Spec:** `docs/superpowers/specs/2026-12-01-inversiones-design.md`. Mockup: `.superpowers/brainstorm/18229-1796140115/content/inversiones-layouts.html` en el árbol principal (opción A).

## Global Constraints

- Todo en el worktree `.claude/worktrees/inversiones`, rama `feat/inversiones` (ya existe y está pusheada). Antes de la Task 1: `bun install --frozen-lockfile`. Commits con pathspec explícito y `git push` al final de cada task; nunca a `main`, sin abrir PR.
- Commits sin trailers ni menciones de Claude, con el estilo del repo: `feat(shared): …`, `feat(server): …`, `feat(client): …`.
- Sin comentarios en el código. Componentes funcionales con props desestructuradas en la firma e interfaces para las props, sin `any`, `key` con id (nunca el índice), filtros y mapeos antes del `return`, returns tempranos para carga y error. Lógica de más de 15 líneas en hooks propios.
- Constantes, lookups y derivaciones viven en módulos de dominio sin React, con su spec al lado. Los componentes solo dibujan.
- Cada archivo de test de cliente nuevo lleva `afterEach(cleanup)`.
- Tests: `bunx vitest run <ruta>` desde la raíz del worktree. Al cierre de cada task, `bun run test` y `bun run typecheck` en verde.
- Textos y valores fijos del spec:
  - clases: `Bonos`, `Acciones`, `Cripto`; sin clase: `Otras`;
  - avisos: `aportes_sin_valor`, y `valor_viejo` a más de **30** días;
  - frescura del MEP: **3** días; retroceso de la consulta en vivo: **7** días;
  - origen: «Ya la tenía al empezar el año» / «La pongo ahora»;
  - introducción: «Con cuánto empezaste, cuánto pusiste y cuánto rindió lo que invertís en bonos, acciones y cripto.»;
  - nota al pie: «Valuado con dólar MEP. Rendimiento simple: ganancia sobre lo que tenías más lo que pusiste.»;
  - vacío: «Anotá con cuánto empezaste el año en cada tipo y empezá a registrar tus aportes».
- Mensajes del servidor:
  - `"Datos del movimiento inválidos"`
  - `"Solo las inversiones llevan aportes y retiros"`
  - `"Movimiento no encontrado"`
  - `"La fecha del movimiento no puede ser futura"`
  - `"Elegí la clase de la inversión"`
  - `"Solo las inversiones llevan clase"`
  - `"Tiene aportes o retiros anotados: borralos antes de cambiar el tipo"`
  - `"Período inválido"`
  - `"No hay cotización del dólar MEP. Actualizá los datos con el botón de la barra superior."`

## Decisiones de este plan (no están en el spec)

- **Alta y aporte en un solo request.** `POST /assets` acepta `aporteInicial: true` («La pongo ahora») y el servidor anota el aporte en el mismo alta. `POST /assets/:id/movements` acepta `valor` opcional («Valor después del aporte») y guarda la valuación de ese día en el mismo request.
- **Cambiar el tipo de una inversión que tiene movimientos** responde 409. Al dejar de ser `inversion`, la clase pasa a `null`.
- **`InvestmentsDTO` trae `activos`**: todos los activos `inversion` del usuario, para las hojas de carga y el editor. Cada clase trae `activoIds`. Responde 204 solo si el usuario no tiene ninguna inversión. Si tiene pero ninguna tiene valor en el período, responde 200 con `clases: []`.
- **`mepDesde` se reemplaza por `mep`**: el MEP usado para `hasta`, que es lo que muestra la nota al pie.
- **Editar desde Inversiones:** en la tabla por clase, el nombre de cada activo es un botón que abre el `ManualAssetEditor`.
- **Colores de clase** (slots de `seriesColor`): acciones 0, bonos 1, cripto 3; «Otras» con `text.secondary`. Ícono de la solapa: `ShowChartOutlined`.

## Review Focus

- **Año sin valores anotados** (ver 2025 con inversiones cargadas desde 2026): la página no se rompe y muestra «No hay valores anotados en este período.» con los botones de carga a la vista (tests en Tasks 4, 5 y 10).
- **Retiros mayores que los aportes, o pérdida:** el puente baja, con la base correcta, y el KPI de ganancia va en rojo (tests de `bridgeSteps` y `gainColor` en Task 6).
- **Período sin meses completos en Flujo** (por ejemplo, enero con el resumen sin importar): la tarjeta muestra solo las notas, sin porcentaje ni barra (test en Task 6).
- **Documento viejo de `inversion` sin `clase` ni `movimientos`** (insertado con `collection.insertOne`): Patrimonio e Inversiones responden y el activo aparece en «Otras» (tests en Tasks 2 y 5).
- **Varios años elegidos** (2025 y 2026): el período va del 1 de enero de 2025 a hoy y el origen «Ya la tenía» propone el 1 de enero de 2026 (test en Task 6).

---

### Task 1: DTOs compartidos

**Files:**
- Modify: `shared/src/dtos.ts`
- Test: `shared/src/dtos.test.ts`

**Interfaces:**
- Produces (todos exportados desde `@ledgerly/shared`):
  - `investmentClassSchema = z.enum(["bonos", "acciones", "cripto"])`, `type InvestmentClass`
  - `INVESTMENT_CLASS_LABELS: Record<InvestmentClass, string>`
  - `investmentMovementTypeSchema = z.enum(["aporte", "retiro"])`, `type InvestmentMovementType`
  - `investmentMovementDtoSchema = { id: string, fecha: isoDate, tipo, monto: positive }`, `type InvestmentMovementDTO`
  - `investmentMovementCreateSchema = { fecha: isoDate, tipo, monto: positive, valor?: nonnegative }`, `.strict()`, `type InvestmentMovementCreateDTO`
  - `manualAssetDtoSchema` suma `clase: investmentClassSchema.nullable()` y `movimientos: InvestmentMovementDTO[]`
  - `manualAssetCreateSchema` suma `clase?: InvestmentClass` y `aporteInicial?: boolean`, con `superRefine`:
    - `tipo === "inversion"` ⇔ hay `clase`;
    - `aporteInicial` solo con `inversion` y `valuacion.monto > 0`.
  - `manualAssetUpdateSchema` suma `clase?: InvestmentClass` (la coherencia con el tipo la valida el servidor)
  - `moneySchema = { ars: number, usd: number }`, `type Money`
  - `investmentWarningSchema = z.enum(["aportes_sin_valor", "valor_viejo"])`, `type InvestmentWarning`
  - `investmentBridgeSchema`, con los campos del spec (`inicio`, `inicioFecha`, `aportes`, `retiros`, `aporteNeto`, `hoy`, `hoyFecha`, `ganancia`, `rendimiento: { ars: number | null, usd: number | null }`, `sinValuar`, `aportesPorMes: { mes, ars }[]`, `avisos`). `type InvestmentBridge`
  - `investmentClassBridgeSchema = investmentBridgeSchema.extend({ clase: investmentClassSchema.nullable(), activoIds: z.array(z.string()) })`, `type InvestmentClassBridge`
  - `investmentsDtoSchema = { desde, hasta, mep: { fecha, valor }, total: InvestmentBridge, clases: InvestmentClassBridge[], activos: ManualAssetDTO[] }`, `type InvestmentsDTO`
  - `macroRefreshDtoSchema.series` suma `usdMep: number`

- [ ] **Step 1: Write the failing tests** en `dtos.test.ts`:

```ts
describe("manualAssetCreateSchema con inversiones", () => {
  const inversion = { nombre: "Binance", tipo: "inversion", moneda: "USD", clase: "cripto", valuacion: { fecha: "2026-01-01", monto: 2000 } };
  it("una inversión exige clase y los demás tipos no la aceptan", () => {
    expect(manualAssetCreateSchema.safeParse(inversion).success).toBe(true);
    expect(manualAssetCreateSchema.safeParse({ ...inversion, clase: undefined }).success).toBe(false);
    expect(manualAssetCreateSchema.safeParse({ ...inversion, tipo: "ahorro" }).success).toBe(false);
  });
  it("aporteInicial solo con inversión y monto positivo", () => {
    expect(manualAssetCreateSchema.safeParse({ ...inversion, aporteInicial: true }).success).toBe(true);
    expect(manualAssetCreateSchema.safeParse({ ...inversion, aporteInicial: true, valuacion: { fecha: "2026-01-01", monto: 0 } }).success).toBe(false);
  });
});

describe("investmentMovementCreateSchema", () => {
  it("pide monto positivo, fecha válida y nada extra", () => {
    expect(investmentMovementCreateSchema.parse({ fecha: "2026-06-10", tipo: "aporte", monto: 500, valor: 3500 }).valor).toBe(3500);
    expect(investmentMovementCreateSchema.safeParse({ fecha: "2026-06-10", tipo: "aporte", monto: 0 }).success).toBe(false);
    expect(investmentMovementCreateSchema.safeParse({ fecha: "2026-02-30", tipo: "retiro", monto: 1 }).success).toBe(false);
    expect(investmentMovementCreateSchema.safeParse({ fecha: "2026-06-10", tipo: "compra", monto: 1 }).success).toBe(false);
    expect(investmentMovementCreateSchema.safeParse({ fecha: "2026-06-10", tipo: "aporte", monto: 1, extra: 1 }).success).toBe(false);
  });
});

it("las etiquetas de clase cubren todas las clases", () => {
  expect(INVESTMENT_CLASS_LABELS).toEqual({ bonos: "Bonos", acciones: "Acciones", cripto: "Cripto" });
});
```

- [ ] **Step 2: Run** `bunx vitest run shared/src/dtos.test.ts`. Expected: FAIL (exports inexistentes).
- [ ] **Step 3: Implement the schemas and types** listed in Interfaces. Agregá `usdMep` al fixture de `macroRefreshDtoSchema` si algún test lo parsea.
- [ ] **Step 4: Run** `bunx vitest run shared/src/dtos.test.ts`. Expected: PASS. `bun run typecheck` va a fallar en el server y el cliente (mapper, `refreshMacroData`, `macroRefreshSummary`): lo arreglan las Tasks 2 y 3, así que esta task se commitea junto con la 2.

### Task 2: Clase y movimientos en el servidor

**Files:**
- Modify: `server/src/db/models.ts` (`manualAssetSchema`), `server/src/http/mappers.ts` (`toManualAssetDTO`), `server/src/http/routes/netWorth.ts`, `server/src/stats/netWorth.ts` (`manualItems`)
- Test: `server/src/http/routes/netWorth.test.ts`, `server/src/http/mappers.test.ts`, `server/src/stats/netWorth.test.ts`

**Interfaces:**
- Consumes: Task 1 schemas.
- Produces:
  - `manualAssetSchema` suma `clase: { type: String, enum: [...], default: null }` y `movimientos: [movementSchema]` (`fecha`, `tipo`, `monto`, con `_id`).
  - `toManualAssetDTO` devuelve `clase` (`?? null`) y `movimientos` ordenados por fecha, con `id = _id.toString()`.
  - `POST /api/net-worth/assets/:id/movements` (201, devuelve `ManualAssetDTO`)
  - `DELETE /api/net-worth/assets/:id/movements/:movementId` (200, devuelve `ManualAssetDTO`)
  - El `detalle` del ítem manual en Patrimonio es `"Inversiones · Cripto"` cuando hay clase.

- [ ] **Step 1: Write the failing route tests** en `netWorth.test.ts`, con el estilo de los existentes y `vi.setSystemTime("2026-10-03T12:00:00Z")`:
  - `POST /assets` con `{ …, tipo: "inversion", clase: "cripto", aporteInicial: true, valuacion: { fecha: "2026-10-01", monto: 1000 } }` → 201, `clase: "cripto"`, `movimientos: [{ fecha: "2026-10-01", tipo: "aporte", monto: 1000, id: expect.any(String) }]`.
  - `POST /assets/:id/movements` `{ fecha: "2026-10-02", tipo: "aporte", monto: 500, valor: 1600 }` → 201, el movimiento queda y aparece la valuación `{ fecha: "2026-10-02", monto: 1600 }`.
  - Movimiento en un activo `ahorro` → 400 `"Solo las inversiones llevan aportes y retiros"`. Con fecha `"2026-10-04"` → 400 `"La fecha del movimiento no puede ser futura"`. Body inválido → 400 `"Datos del movimiento inválidos"`. Activo inexistente → 404.
  - `DELETE …/movements/:movementId` borra el movimiento; con un id que no existe → 404 `"Movimiento no encontrado"`.
  - `PATCH` con `{ tipo: "inversion" }` sobre un `ahorro`, sin clase → 400 `"Elegí la clase de la inversión"`. Con `{ tipo: "inversion", clase: "bonos" }` → 200. Con `{ clase: "bonos" }` sobre un `ahorro` → 400 `"Solo las inversiones llevan clase"`.
  - `PATCH { tipo: "ahorro" }` sobre una inversión con movimientos → 409 `"Tiene aportes o retiros anotados: borralos antes de cambiar el tipo"`. Sin movimientos → 200 y `clase: null`.
  - `PATCH { valuacion }` sobre una inversión vieja sin clase, insertada con `ManualAssetModel.collection.insertOne({ userId: auth.userId, nombre: "Vieja", tipo: "inversion", moneda: "ARS", valuaciones: [{ fecha: "2026-09-01", monto: 10 }] })` → 200, con `clase: null` y `movimientos: []`.
- [ ] **Step 2: Write the failing stats test** en `server/src/stats/netWorth.test.ts`: un activo `{ tipo: "inversion", clase: "cripto", … }` da un ítem con `detalle: "Inversiones · Cripto"`, y uno sin clase da `"Inversiones"`.
- [ ] **Step 3: Run** `bunx vitest run server/src/http/routes/netWorth.test.ts server/src/stats/netWorth.test.ts server/src/http/mappers.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement** el modelo, el mapper y las rutas:
  - La validación de clase en `PATCH` mira el tipo resultante (`tipo ?? doc.tipo`):
    - `clase` presente con tipo resultante ≠ `inversion` → 400;
    - pasar a `inversion` sin clase (ni en el body ni en el doc) → 400;
    - dejar `inversion` con movimientos → 409; sin movimientos, la clase pasa a `null`.
  - `valor` en el POST de movimientos reutiliza `upsertValuation`.
  - Mensajes exactos de Global Constraints.
- [ ] **Step 5: Run** los tres archivos de test. Expected: PASS. Corré `bun run test` y `bun run typecheck`; el typecheck del cliente puede fallar solo por `macroRefreshSummary` (Task 3).
- [ ] **Step 6: Commit** las Tasks 1 y 2:

```bash
git add shared/src/dtos.ts shared/src/dtos.test.ts server/src/db/models.ts server/src/http/mappers.ts server/src/http/mappers.test.ts server/src/http/routes/netWorth.ts server/src/http/routes/netWorth.test.ts server/src/stats/netWorth.ts server/src/stats/netWorth.test.ts
git commit -m "feat(server): clase y aportes en los activos de tipo inversión"
git push
```

### Task 3: Dólar MEP

**Files:**
- Modify: `server/src/fx/dollarRate.ts`, `server/src/fx/macroSources.ts`, `server/src/db/models.ts` (enum de `serie`), `server/src/import/backfillMacro.ts`, `server/src/import/refreshMacroData.ts`, `client/src/macroRefreshSummary.ts`
- Create: `server/src/fx/mepOnDate.ts`
- Test: `server/src/fx/dollarRate.test.ts`, `server/src/fx/macroSources.test.ts`, `server/src/fx/mepOnDate.test.ts`, `client/src/macroRefreshSummary.test.ts` y los tests de `backfillMacro`/`refreshMacroData` si fijan las claves

**Interfaces:**
- Produces:
  - `fetchMepRate(dateIso: string, maxLookbackDays = 7): Promise<number | null>`: la misma lógica que `fetchOficialRate` contra `…/cotizaciones/dolares/bolsa`. Las dos comparten un `fetchDollarRate(casa: "oficial" | "bolsa", …)` interno.
  - `fetchMepSeries(): Promise<SeriePoint[]>`: `venta` de `…/cotizaciones/dolares/bolsa`, desde `MACRO_START`.
  - Serie `usd_mep` en el enum, en `MacroSerieName`, en `MacroBackfillResult` y en `MacroRefreshDTO.series.usdMep`.
  - `MEP_FRESHNESS_DAYS = 3`
  - `createMepResolver(serie: SeriePoint[], fetchRate?: (fecha: string) => Promise<number | null>): (fecha: string) => Promise<SeriePoint | null>`
  - `refreshSummaryMessage` cuenta `usdMep` con la etiqueta `"MEP"`.

- [ ] **Step 1: Write the failing tests** en `mepOnDate.test.ts`:

```ts
const serie = [{ fecha: "2026-11-25", valor: 1600 }, { fecha: "2026-11-28", valor: 1650 }];
it("usa la serie si el último punto está a 3 días o menos", async () => {
  const fetchRate = vi.fn();
  const mep = createMepResolver(serie, fetchRate);
  expect(await mep("2026-12-01")).toEqual({ fecha: "2026-11-28", valor: 1650 });
  expect(fetchRate).not.toHaveBeenCalled();
});
it("si la serie está vieja o no llega, pide en vivo una sola vez por fecha", async () => {
  const fetchRate = vi.fn().mockResolvedValue(1700);
  const mep = createMepResolver(serie, fetchRate);
  expect(await mep("2026-12-05")).toEqual({ fecha: "2026-12-05", valor: 1700 });
  await mep("2026-12-05");
  expect(await mep("2024-12-31")).toEqual({ fecha: "2024-12-31", valor: 1700 });
  expect(fetchRate).toHaveBeenCalledTimes(2);
});
it("sin serie ni respuesta devuelve null", async () => {
  expect(await createMepResolver([], vi.fn().mockResolvedValue(null))("2026-12-01")).toBeNull();
});
```

  En `dollarRate.test.ts`, que `fetchMepRate("2026-11-27")` pida `…/dolares/bolsa/2026/11/27` y devuelva `venta`, con el mismo retroceso que el oficial. En `macroSources.test.ts`, que `fetchMepSeries` filtre por `MACRO_START`. En `macroRefreshSummary.test.ts`, que el fixture lleve `usdMep` y que una serie MEP vacía figure como «sin datos: MEP».
- [ ] **Step 2: Run** `bunx vitest run server/src/fx client/src/macroRefreshSummary.test.ts server/src/import`. Expected: FAIL.
- [ ] **Step 3: Implement** lo de Interfaces. `createMepResolver` usa `pointOnDate` y `daysBetween` de `stats/months.ts`, y envuelve `fetchRate` con `createRateResolver` para la caché.
- [ ] **Step 4: Run** lo mismo que el Step 2, más `bun run test` y `bun run typecheck`. Expected: todo en verde.
- [ ] **Step 5: Commit** `feat(server): serie y cotización del dólar MEP` con los archivos de esta task, y `git push`.

### Task 4: Cálculo del puente

**Files:**
- Create: `server/src/stats/investments.ts`
- Test: `server/src/stats/investments.test.ts`

**Interfaces:**
- Consumes: `ManualAssetDTO`, `InvestmentBridge`, `InvestmentClassBridge`, `InvestmentsDTO` (Task 1); `SeriePoint`.
- Produces:
  - `investmentAssets(assets: ManualAssetDTO[]): ManualAssetDTO[]`: solo `tipo === "inversion"`.
  - `firstInvestmentDate(assets: ManualAssetDTO[]): string | null`: la fecha más vieja entre valuaciones y movimientos.
  - `investmentRateDates(assets: ManualAssetDTO[], desde: string, hasta: string): string[]`: fechas ordenadas y sin repetir. Incluye inicio y hoy de cada activo, cada movimiento del puente o sin valuar, y `hasta`.
  - `buildInvestments(assets: ManualAssetDTO[], desde: string, hasta: string, mep: Map<string, number>, mepHasta: SeriePoint): InvestmentsDTO`

Reglas, copiadas del spec (sección Cálculo):
- **Inicio:**
  1. la última valuación ≤ `desde`;
  2. si no hay, la primera valuación del período, siempre que no haya ningún movimiento con fecha ≤ la suya;
  3. si no, 0, con `inicioFecha: null`.
- **Hoy:** la última valuación ≤ `hasta`. Un activo sin valuación ≤ `hasta` no entra.
- **Movimientos del puente:** fecha > la del inicio (o ≥ `desde` si el inicio es 0) y ≤ `hoyFecha`. Los posteriores a `hoyFecha` y ≤ `hasta` van a `sinValuar`.
- **Conversión:** cada monto con el MEP de su propia fecha.
- **Ganancia:** `hoy − inicio − aportes + retiros`. **Rendimiento:** `ganancia / (inicio + aportes − retiros)`, `null` si ese divisor es ≤ 0.
- **Avisos:** `aportes_sin_valor` si `sinValuar.ars !== 0`; `valor_viejo` si `daysBetween(hoyFecha, hasta) > 30`.
- **Clases:** orden bonos, acciones, cripto, `null` al final; solo las que tienen algún activo.
- **Total:** suma de las clases. `inicioFecha` es la mínima, `hoyFecha` la máxima, los avisos sin repetir y `aportesPorMes` sumado por mes.
- `activos` del DTO = `investmentAssets(assets)` completos.

- [ ] **Step 1: Write the failing tests**, con `MEP = new Map([["2026-01-01", 1000], ["2026-06-10", 1200], ["2026-11-30", 1500], ["2026-12-01", 1500]])`, `desde = "2026-01-01"` y `hasta = "2026-12-01"`:
  - **Bonos ARS** con valuaciones `2026-01-01: 1_000_000` y `2026-11-30: 1_800_000`, y aporte `2026-06-10: 500_000`:
    - `inicio: { ars: 1_000_000, usd: 1000 }`, `aportes.ars: 500_000`, `hoy: { ars: 1_800_000, usd: 1200 }`;
    - `ganancia.ars: 300_000`, `rendimiento.ars: 0.2`;
    - `ganancia.usd` ≈ `-216.67` y `rendimiento.usd` ≈ `-0.1529` (`toBeCloseTo(…, 2)`): la devaluación se ve en dólares.
  - **Cripto USD** con valuaciones `2026-01-01: 2000` y `2026-11-30: 3000`, aporte `2026-06-10: 500` y retiro `2026-06-10: 100`:
    - `aporteNeto.usd: 400`, `ganancia.usd: 600`, `rendimiento.usd: 0.25`;
    - `ganancia.ars: 2_020_000`.
  - **Inicio:**
    - valuación del `2025-12-15` y aporte del `2025-12-20` → `inicioFecha: "2025-12-15"` y el aporte cuenta;
    - sin valuación ≤ `desde`, primera del `2026-01-05` sin movimientos antes → `inicioFecha: "2026-01-05"`;
    - valuación y aporte del mismo día `2026-06-10` → `inicio.ars: 0`, `aportes` = el monto, `ganancia: 0`.
  - **Sin valuar:** un aporte del `2026-12-01` con `hoyFecha` `2026-11-30` no entra en `aportes`; queda en `sinValuar` y suma el aviso `aportes_sin_valor`.
  - **Valor viejo:** `hoyFecha` `2026-10-15` con `hasta` `2026-12-01` → aviso `valor_viejo`.
  - **Agrupación:** un activo sin clase va último con `clase: null`. Uno con todas sus valuaciones posteriores a `hasta` no aparece en `clases`, pero sí en `activos`.
  - `aportesPorMes` del total = `[{ mes: "2026-06", ars: … }]` con lo neto de bonos y cripto.
  - `investmentRateDates` del caso Bonos = `["2026-01-01", "2026-06-10", "2026-11-30", "2026-12-01"]`.
- [ ] **Step 2: Run** `bunx vitest run server/src/stats/investments.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** las funciones de Interfaces. Convertí con un `toMoney(monto, moneda, fecha, mep): Money` interno; si una fecha no está en el mapa, lanzá un `Error` (la ruta resuelve antes todas las fechas de `investmentRateDates`).
- [ ] **Step 4: Run** el test. Expected: PASS.
- [ ] **Step 5: Commit** `feat(server): cálculo del puente de inversiones` y `git push`.

### Task 5: `GET /api/net-worth/investments`

**Files:**
- Modify: `server/src/http/routes/netWorth.ts`
- Test: `server/src/http/routes/netWorth.test.ts` (mockeá `fetchMepRate` junto a `fetchOficialRate`)

**Interfaces:**
- Consumes: Task 3 (`createMepResolver`, `fetchMepRate`, serie `usd_mep`); Task 4.
- Produces: `GET /api/net-worth/investments?desde=YYYY-MM-DD&hasta=YYYY-MM-DD`, ambos opcionales:
  - `hasta` = `min(hasta ?? hoy, hoy)`; `desde` = `desde ?? firstInvestmentDate`;
  - fechas mal formadas o `desde > hasta` → 400 `"Período inválido"`;
  - sin activos `inversion` → 204;
  - si falta el MEP de alguna fecha de `investmentRateDates` → 503 con el mensaje MEP;
  - si no, 200 `InvestmentsDTO`.

- [ ] **Step 1: Write the failing tests**, con la fecha fija `2026-12-01` y la serie `usd_mep` cargada en `MacroSeriesModel` para las fechas del caso:
  - sin inversiones → 204 y `fetchMepRate` no se llama;
  - con el caso Bonos de la Task 4 → 200, el body pasa `investmentsDtoSchema.parse` y `total.ganancia.ars === 300_000`;
  - sin `desde`, usa la primera fecha de las inversiones (`body.desde`);
  - `hasta=2027-01-01` → `body.hasta === "2026-12-01"`;
  - `desde=2026-02-30` y `desde=2026-12-02&hasta=2026-12-01` → 400 `"Período inválido"`;
  - serie vacía y `fetchMepRate` → `null` → 503 con el mensaje MEP; serie vieja y `fetchMepRate` → 1700 → 200 con `mep.valor === 1700`;
  - inversión vieja sin clase (`collection.insertOne`) → aparece con `clase: null`;
  - `desde=2025-01-01&hasta=2025-12-31` con inversiones solo de 2026 → 200 con `clases: []` y `activos` con lo cargado.
- [ ] **Step 2: Run** `bunx vitest run server/src/http/routes/netWorth.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** la ruta:
  - leé `ManualAssetModel.find({ userId, tipo: "inversion" })` y la serie `usd_mep`;
  - resolvé con `createMepResolver` cada fecha de `investmentRateDates`, con `Promise.all`;
  - armá el `Map` y llamá a `buildInvestments`.
- [ ] **Step 4: Run** el test, más `bun run test` y `bun run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(server): endpoint del puente de inversiones` y `git push`.

### Task 6: Dominio y hooks del cliente

**Files:**
- Create: `client/src/investments.ts`
- Modify: `client/src/api/hooks.ts`
- Test: `client/src/investments.test.ts`

**Interfaces:**
- Consumes: Tasks 1 y 5; `YearSelection` (`filters/globalFilters.ts`), `CashFlowMonthDTO`, `InflationRateDTO`, `formatMonthYear`, `monthOf`.
- Produces:
  - `interface InvestmentPeriod { desde: string | undefined; hasta: string }`
  - `investmentPeriod(selection: YearSelection, today: string): InvestmentPeriod`: con «todos», `{ desde: undefined, hasta: today }`; con años, del 1 de enero del primero al `min(31 de diciembre del último, today)`.
  - `yearStartOf(selection: YearSelection, today: string): string`: el 1 de enero del último año elegido, o del año de `today` con «todos».
  - `classLabel(clase: InvestmentClass | null): string`: `"Otras"` para `null`.
  - `CLASS_COLOR_SLOT: Record<InvestmentClass, number> = { acciones: 0, bonos: 1, cripto: 3 }`
  - `interface FundingSummary { ingresos: number; tarjetas: number; hipoteca: number; otros: number; libre: number; invertido: number; porcentaje: number | null; sinInvertir: number; excedente: number; meses: number; notas: string[] }`
  - `fundingSummary(meses: CashFlowMonthDTO[], desde: string, hasta: string, aportesPorMes: { mes: string; ars: number }[]): FundingSummary`
  - `periodInflation(inflation: InflationRateDTO[], desde: string, hasta: string): number | null`: IPC acumulado en %, de los meses publicados entre `monthOf(desde)` y `monthOf(hasta)` inclusive; `null` si no hay ninguno.
  - `interface BridgeStep { paso: "Inicio" | "Aportes" | "Rendimiento" | "Hoy"; base: number; valor: number; negativo: boolean }`
  - `bridgeSteps(bridge: InvestmentBridge, currency: Currency): BridgeStep[]`
  - `gainColor(ganancia: number): "success" | "error"`: `success` si es ≥ 0.
  - `warningLabel(aviso: InvestmentWarning, bridge: InvestmentBridge, currency: Currency): string`:
    - `aportes_sin_valor` → `"+ <monto> sin valuar"`;
    - `valor_viejo` → `"Último valor: <formatDayMonth(hoyFecha)>"`.
  - Hooks:
    - `useInvestments(period: InvestmentPeriod)`: queryKey `["investments", desde ?? "all", hasta]`; devuelve `InvestmentsDTO | null` (204 → `null`).
    - `useAddInvestmentMovement()`: `{ id, body: InvestmentMovementCreateDTO }`.
    - `useDeleteInvestmentMovement()`: `{ id, movementId }`.
    - Todas las mutaciones de activos (las cuatro existentes y las dos nuevas) invalidan `["net-worth"]` y `["investments"]` con un `invalidateAssets(qc)` compartido.

`fundingSummary`:
- suma los meses `completo` con `mes` dentro de `[monthOf(desde), monthOf(hasta)]`; `otros = auto + servicios + suscripciones`, `libre = Σ margen`;
- `invertido` = suma de `aportesPorMes` de esos mismos meses;
- `porcentaje = libre > 0 ? invertido / libre : null`;
- `sinInvertir = max(libre − invertido, 0)` y `excedente = max(invertido − libre, 0)`;
- `notas`, una por mes del rango que no sea `completo`:
  - `incompleto` → `` `Sin ${formatMonthYear(mes)}: falta ${lista}` ``, donde `lista` son los `faltantes` con la primera letra en minúscula, unidos con `", "` y `" y "` al final;
  - `en_curso` → `` `Sin ${formatMonthYear(mes)}: todavía no cerró` ``;
  - los `proyectado` se ignoran.

- [ ] **Step 1: Write the failing tests:**
  - `investmentPeriod`:
    - `{ kind: "years", years: ["2025", "2026"] }` con hoy `2026-12-01` → `{ desde: "2025-01-01", hasta: "2026-12-01" }`;
    - `["2025"]` → `hasta: "2025-12-31"`;
    - «todos» → `desde: undefined`.
  - `yearStartOf` con `["2025", "2026"]` → `"2026-01-01"`; con «todos» y hoy `2026-12-01` → `"2026-01-01"`.
  - `fundingSummary`, con enero y febrero `completo` (margen 1000 y 800), octubre `incompleto` con faltantes `["Resumen Visa", "Recibo de sueldo"]`, diciembre `en_curso` y aportes `[{ mes: "2026-01", ars: 900 }, { mes: "2026-12", ars: 5000 }]`:
    - `libre: 1800`, `invertido: 900`, `porcentaje: 0.5`, `sinInvertir: 900`;
    - `notas`: `["Sin octubre 2026: falta resumen Visa y recibo de sueldo", "Sin diciembre 2026: todavía no cerró"]`;
    - sin meses completos → `meses: 0`, `porcentaje: null`, con las notas igual.
  - `periodInflation` con `[{ periodo: "2026-01", variacionMensual: 2 }, { periodo: "2026-02", variacionMensual: 3 }]` → `5.06` (`toBeCloseTo`).
  - `bridgeSteps` con `inicio: 1000`, `aporteNeto: 400`, `ganancia: 600` y `hoy: 2000` →
    `[{ paso: "Inicio", base: 0, valor: 1000 }, { paso: "Aportes", base: 1000, valor: 400 }, { paso: "Rendimiento", base: 1400, valor: 600 }, { paso: "Hoy", base: 0, valor: 2000 }]`, todos `negativo: false`.
    Con `aporteNeto: -200` y `ganancia: -300` → Aportes `{ base: 800, valor: 200, negativo: true }` y Rendimiento `{ base: 500, valor: 300, negativo: true }`.
  - `gainColor(-1)` → `"error"`, `gainColor(0)` → `"success"`.
  - `classLabel(null)` → `"Otras"`; `warningLabel("aportes_sin_valor", …)` con `sinValuar.ars: 500_000` en ARS → `` `+ ${formatMoney(500_000, "ARS")} sin valuar` ``.
- [ ] **Step 2: Run** `bunx vitest run client/src/investments.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** las funciones y los hooks de Interfaces.
- [ ] **Step 4: Run** el test, más `bun run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(client): dominio y hooks de inversiones` y `git push`.

### Task 7: Clase, origen y movimientos en el editor de activos

**Files:**
- Modify: `client/src/netWorth.ts`, `client/src/components/useManualAssetForm.ts`, `client/src/components/ManualAssetEditor.tsx`, `client/src/components/useManualAssetEditor.ts`, `client/src/pages/NetWorthPage.tsx` (pasa `yearStart` y `onDeleteMovement`)
- Test: `client/src/netWorth.test.ts`, `client/src/components/ManualAssetEditor.test.tsx`, `client/src/pages/NetWorthPage.test.tsx` (los fixtures de `ManualAssetDTO` suman `clase: null, movimientos: []`)

**Interfaces:**
- Consumes: Tasks 1 y 6 (`yearStartOf`, hooks).
- Produces:
  - `type AssetOrigin = "tenia" | "ahora"`, `ASSET_ORIGIN_LABELS: Record<AssetOrigin, string>` con los textos del spec.
  - `AssetDraft` suma `clase: InvestmentClass | null` y `origen: AssetOrigin`.
  - `interface DraftDates { today: string; yearStart: string }`
  - `assetDraftFrom(asset: ManualAssetDTO | null, dates: DraftDates, presetTipo?: ManualAssetType): AssetDraft`: un alta con `presetTipo: "inversion"` arranca con `origen: "tenia"` y `fecha: yearStart`.
  - `draftWithTipo(draft: AssetDraft, tipo: ManualAssetType, dates: DraftDates, isNew: boolean): AssetDraft`:
    - en un alta, pasar a `inversion` aplica `draftWithOrigin(…, "tenia")`;
    - dejar `inversion` pone `clase: null`.
  - `draftWithOrigin(draft: AssetDraft, origen: AssetOrigin, dates: DraftDates): AssetDraft`: `fecha = origen === "tenia" ? yearStart : today`.
  - `assetRequest(draft, asset, today)`:
    - devuelve `null` si el tipo es `inversion` y `clase` es `null`;
    - el alta manda `clase` (solo con `inversion`) y `aporteInicial: true` con `origen: "ahora"`;
    - la edición manda `clase` si cambió.
  - `ManualAssetEditor` suma las props `yearStart: string`, `presetTipo?: ManualAssetType` y `onDeleteMovement: (movementId: string) => void`.
  - `useManualAssetEditor` suma `openNew(presetTipo?: ManualAssetType)` y `deleteMovement(movementId: string)`.

- [ ] **Step 1: Write the failing tests:**
  - **`netWorth.test.ts`:**
    - `assetDraftFrom(null, { today: "2026-12-01", yearStart: "2026-01-01" }, "inversion")` → `{ tipo: "inversion", origen: "tenia", fecha: "2026-01-01", clase: null }`;
    - `draftWithOrigin(…, "ahora", …).fecha === "2026-12-01"`;
    - `assetRequest` con inversión sin clase → `null`;
    - con `clase: "cripto"` y `origen: "ahora"` → el body del alta lleva `{ clase: "cripto", aporteInicial: true }`;
    - un `ahorro` no manda `clase` ni `aporteInicial`;
    - editar una inversión vieja sin clase pide clase (`null` hasta elegirla).
  - **`ManualAssetEditor.test.tsx`:**
    - con tipo «Inversiones» aparecen el combobox «Clase» y el grupo «origen»; al elegir «La pongo ahora», la fecha pasa a hoy;
    - editando una inversión con movimientos se ve la lista «Aportes y retiros», y el botón `borrar aporte del 2026-06-10` llama a `onDeleteMovement` con el id.
- [ ] **Step 2: Run** `bunx vitest run client/src/netWorth.test.ts client/src/components/ManualAssetEditor.test.tsx client/src/pages/NetWorthPage.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement:**
  - las funciones del dominio;
  - en `useManualAssetForm`, los setters nuevos (`setClase`, `setOrigen`), y que `setTipo` use `draftWithTipo`;
  - los campos del editor: Clase como `TextField select` solo con `inversion`; Origen como `ToggleButtonGroup` con `aria-label="origen"`, solo en un alta de `inversion`;
  - `MovementHistory` como `List` con `aria-label="aportes y retiros"`, con el mismo patrón que `ValuationHistory`;
  - `deleteMovement` usando `useDeleteInvestmentMovement`.
  - `NetWorthPage` pasa `yearStart = yearStartOf(yearSelection, todayIso())`.
- [ ] **Step 4: Run** lo mismo que el Step 2, más `bun run test` y `bun run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(client): clase, origen y aportes en el editor de activos` y `git push`.

### Task 8: Hojas «Anotar aporte» y «Anotar valor»

**Files:**
- Create: `client/src/investmentForms.ts`, `client/src/components/useInvestmentMovementForm.ts`, `client/src/components/useInvestmentValueForm.ts`, `client/src/components/InvestmentMovementSheet.tsx`, `client/src/components/InvestmentValueSheet.tsx`
- Test: `client/src/investmentForms.test.ts`, `client/src/components/InvestmentMovementSheet.test.tsx`, `client/src/components/InvestmentValueSheet.test.tsx`

**Interfaces:**
- Consumes: Tasks 1 y 6 (`classLabel`, hooks), `parseMoneyInput`, `formatMoneyInput`, `latestValuation`.
- Produces:
  - `investmentOptions(assets: ManualAssetDTO[]): { id: string; label: string }[]`: `"<nombre> · <classLabel> · <moneda>"`.
  - `interface MovementDraft { assetId: string; tipo: InvestmentMovementType; fecha: string; monto: string; valor: string }`
  - `movementDraftFrom(assets: ManualAssetDTO[], today: string, assetId?: string): MovementDraft`: preelige `assetId` si viene, o la única inversión si hay una sola; si no, `""`.
  - `movementRequest(draft: MovementDraft, today: string): { id: string; body: InvestmentMovementCreateDTO } | null`
  - `interface ValueDraft { assetId: string; fecha: string; valor: string }`
  - `valueDraftFrom(assets: ManualAssetDTO[], today: string, assetId?: string): ValueDraft`: `valor` precargado con la última valuación.
  - `valueRequest(draft: ValueDraft, today: string): { id: string; body: ManualAssetUpdateDTO } | null`: el body es `{ valuacion: { fecha, monto } }`.
  - `InvestmentMovementSheet({ open, assets, assetId, today, onClose })` y `InvestmentValueSheet({ open, assets, assetId, today, onClose })`: cada una con su hook de formulario y su mutación (`useAddInvestmentMovement`, y `useUpdateManualAsset` para el valor). Se cierran al guardar y muestran el error del servidor en un `Alert`.

- [ ] **Step 1: Write the failing tests:**
  - **`investmentForms.test.ts`:**
    - con una sola inversión, `movementDraftFrom` la preelige;
    - `movementRequest({ assetId: "a", tipo: "aporte", fecha: "2026-11-30", monto: "500.000", valor: "" }, "2026-12-01")` → `{ id: "a", body: { fecha: "2026-11-30", tipo: "aporte", monto: 500000 } }`;
    - con `valor: "1.800.000"`, el body suma `valor: 1800000`;
    - monto vacío o 0, fecha futura o sin `assetId` → `null`;
    - `valueRequest` arma `{ valuacion }`.
  - **Hojas** (`renderWithProviders` y `fetch` stubeado, como `NetWorthPage.test.tsx`):
    - «Anotar aporte» con dos inversiones exige elegir una («Inversión»), y la etiqueta del monto dice «Monto en dólares» para una inversión en USD;
    - Guardar hace `POST /api/net-worth/assets/<id>/movements` con el body esperado;
    - «Anotar valor» hace `PATCH /api/net-worth/assets/<id>` con `{ valuacion }`.
- [ ] **Step 2: Run** `bunx vitest run client/src/investmentForms.test.ts client/src/components/InvestmentMovementSheet.test.tsx client/src/components/InvestmentValueSheet.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** con `ResponsiveSheet`, con los mismos campos y estilo que `ManualAssetEditor`:
  - Aporte/Retiro como `ToggleButtonGroup` con `aria-label="tipo de movimiento"`;
  - fecha `type="date"` con `max = today`;
  - monto con `inputMode: "decimal"`;
  - «Valor de la inversión después del aporte» opcional.
- [ ] **Step 4: Run** lo mismo que el Step 2, más `bun run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(client): hojas para anotar aportes y valores` y `git push`.

### Task 9: Componentes del puente

**Files:**
- Create: `client/src/components/InvestmentKpiCards.tsx`, `client/src/components/charts/InvestmentBridgeChart.tsx`, `client/src/components/InvestmentFundingCard.tsx`, `client/src/components/InvestmentClassSection.tsx`
- Test: `client/src/components/InvestmentKpiCards.test.tsx`, `client/src/components/InvestmentFundingCard.test.tsx`, `client/src/components/InvestmentClassSection.test.tsx`

**Interfaces:**
- Consumes: Task 6 (`bridgeSteps`, `fundingSummary` ya calculado, `classLabel`, `CLASS_COLOR_SLOT`, `warningLabel`), `Kpi`, `KpiGrid`, `ChartCard`, `RecordCard`, `seriesColor`, `nivoTheme`, `useIsMobile`.
- Produces:
  - `InvestmentKpiCards({ total: InvestmentBridge; currency: Currency; inflacion: number | null })`: los cuatro KPIs del spec:
    - «Empezaste con»;
    - «Pusiste en el período», con el subtítulo `+ <monto> todavía sin valuar` si `sinValuar` ≠ 0;
    - «Ganó el mercado», con el subtítulo `<rendimiento con signo>`, más `· IPC del período <x %>` en ARS si `inflacion !== null`, con el color de `gainColor`;
    - «Tenés hoy».

    Cada uno con la otra moneda como `≈ …` (salvo el de ganancia, que lleva el %).
  - `InvestmentBridgeChart({ steps: BridgeStep[]; currency: Currency })`: `ResponsiveBar` apilado con una serie `base` transparente y una `valor`; Inicio en `secondary`, Aportes en `primary`, Rendimiento en `success`/`error` según `negativo`, Hoy en `text.primary`.
  - `InvestmentFundingCard({ summary: FundingSummary })`:
    - `ChartCard` «De dónde salió la plata para invertir», con el subtítulo «Meses completos de Flujo, en pesos.» (sigue en pesos aunque la moneda elegida sea USD);
    - filas Ingresos / Tarjetas de crédito / Crédito hipotecario / Auto, servicios y suscripciones / **Te quedó libre**;
    - con `excedente > 0`, la línea «Pusiste <excedente> más de lo que te quedó libre: salió de ahorros o de antes del período»; si no, la barra «A la cartera» / «Quedó en la cuenta o se gastó fuera de lo registrado»;
    - las `notas` en `caption`; con `meses === 0`, solo las notas.
  - `InvestmentClassSection({ clases: InvestmentClassBridge[]; total: InvestmentBridge; assets: ManualAssetDTO[]; currency: Currency; onEditAsset: (id: string) => void; onAddValue: (assetId: string) => void })`:
    - en compu, una tabla con Tipo · Inicio · Pusiste · Hoy · Rendimiento y la fila Total; en el celular, `RecordCard` por clase;
    - en cada clase, botones con `aria-label="editar <nombre>"` por activo y chips con `warningLabel`; el chip de `aportes_sin_valor` llama a `onAddValue` con el primer activo de la clase.

- [ ] **Step 1: Write the failing tests:**
  - **KPIs:**
    - con el total del caso Bonos de la Task 4 en ARS e `inflacion: 21` se ven «Empezaste con», «Pusiste en el período», «Ganó el mercado» y «Tenés hoy», y el subtítulo `+20,0% · IPC del período 21,0%`;
    - en USD el subtítulo no menciona el IPC;
    - con `sinValuar.ars: 500_000` aparece `` `+ ${formatMoney(500_000, "ARS")} todavía sin valuar` ``.
  - **Tarjeta de Flujo:**
    - con el `FundingSummary` de la Task 6 se ven las cinco filas, «Invertiste 50,0% de lo que te quedó libre» y las dos notas;
    - con `excedente: 300` aparece la línea de ahorros y no la barra;
    - con `meses: 0` solo están las notas.
  - **Tabla por clase:** filas «Bonos», «Cripto» y «Otras» en ese orden más «Total»; `editar Binance` llama a `onEditAsset("a-binance")`; el chip `+ … sin valuar` llama a `onAddValue`; con `emulateMobile()` se ven `RecordCard` en vez de la tabla.
- [ ] **Step 2: Run** `bunx vitest run client/src/components/InvestmentKpiCards.test.tsx client/src/components/InvestmentFundingCard.test.tsx client/src/components/InvestmentClassSection.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** los cuatro componentes, con formateo y derivaciones tomados de la Task 6. La tabla usa `Table` de MUI, como `PayslipsTable`.
- [ ] **Step 4: Run** lo mismo que el Step 2, más `bun run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(client): KPIs, puente, flujo y tabla de inversiones` y `git push`.

### Task 10: Página, ruta y solapa

**Files:**
- Create: `client/src/pages/InvestmentsPage.tsx`, `client/src/pages/useInvestmentsPage.ts`
- Modify: `client/src/App.tsx`, `client/src/components/layout/navItems.ts`
- Test: `client/src/pages/InvestmentsPage.test.tsx`, `client/src/components/layout/navItems.test.ts`, `client/src/App.test.tsx`

**Interfaces:**
- Consumes: Tasks 6 a 9, `useCashFlow`, `useInflation`, `useGlobalFilters`, `FiltersBar`, `ManualAssetEditor` / `useManualAssetEditor`.
- Produces:
  - Ruta `/inversiones` con `PageTransition`; solapa `{ to: "/inversiones", label: "Inversiones", icon: ShowChartOutlinedIcon }` entre Patrimonio y Contexto.
  - `useInvestmentsPage()`: período, consultas, `funding = fundingSummary(…)` con `data.desde`/`data.hasta`, `steps`, `inflacion` y el estado abierto o cerrado de las dos hojas (`openMovement`, `openValue(assetId?)`).

- [ ] **Step 1: Write the failing tests:**
  - `navItems.test.ts`: Patrimonio = `["Patrimonio", "Inversiones", "Contexto"]` y 14 rutas.
  - `App.test.tsx`: `{ path: "/inversiones", section: "Patrimonio", tab: "Inversiones" }` en `NEW_SECTIONS`.
  - `InvestmentsPage.test.tsx` (stub de `fetch` para `/api/net-worth/investments…`, `/api/cash-flow` y `/api/inflation`; gráfico mockeado como en `NetWorthPage.test.tsx`):
    - muestra la introducción, los KPIs, «De dónde salió la plata para invertir», la tabla y la nota al pie con la fecha de `mep`;
    - `?year=2026` pide `desde=2026-01-01&hasta=<hoy>`; `?year=all` pide sin `desde`;
    - 204 → el texto vacío y el botón «Agregar inversión», que abre «Nuevo activo» con el tipo «Inversiones» elegido;
    - `clases: []` → «No hay valores anotados en este período.» con los tres botones a la vista;
    - 503 → el mensaje del servidor, y los botones siguen;
    - «Anotar aporte» abre su hoja; «editar Binance» abre «Editar activo».
- [ ] **Step 2: Run** `bunx vitest run client/src/pages/InvestmentsPage.test.tsx client/src/components/layout/navItems.test.ts client/src/App.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement:**
  - `FiltersBar` con `["year", "currency"]`;
  - el encabezado con la introducción y los botones «Anotar aporte», «Anotar valor» y «Agregar inversión», con el mismo layout que `NetWorthHeader`;
  - cargando y error con returns tempranos;
  - grilla: KPIs, puente y tarjeta de Flujo lado a lado en `md` (`1.2fr 1fr`), y la sección por clase a todo el ancho;
  - nota al pie: «Valuado con dólar MEP (<formatMoney(mep.valor)> al <mep.fecha>). Rendimiento simple: ganancia sobre lo que tenías más lo que pusiste.».
- [ ] **Step 4: Run** lo mismo que el Step 2, más `bun run test` y `bun run typecheck`. Expected: todo en verde.
- [ ] **Step 5: Commit** `feat(client): solapa Inversiones en Patrimonio` y `git push`.

### Task 11: Verificación en el navegador

**Files:** ninguno (si aparece un arreglo, va con su test en la task dueña del código).

- [ ] **Step 1:** Restaurá la base real en el Mongo local para no escribir en Atlas: `bun run backup` y después `bun run backup:restore-local`, con `docker compose up -d`.
- [ ] **Step 2:** Levantá el server en el puerto 4000 contra esa base. El 4100 es del servicio instalado: no lo toques. Después `bunx vite --port 5173` en `client/`, y entrá con Google en `localhost:5173`.
- [ ] **Step 3:** Toca el botón de actualizar datos y chequeá que el resumen cuente puntos de «MEP».
- [ ] **Step 4:** En `/inversiones`:
  - agregá Bonos en pesos («Ya la tenía») y Cripto en dólares («La pongo ahora»);
  - anotá un aporte con «Valor después del aporte» y otro aporte sin valor;
  - chequeá el puente, el chip «sin valuar», el cambio a USD, el filtro 2025 («No hay valores anotados…»), y que Patrimonio muestre «Inversiones · Cripto».
- [ ] **Step 5:** Repetí en 390 px de ancho: KPIs 2×2, tarjetas en vez de tabla, hojas como bottom sheet y sin scroll horizontal.
- [ ] **Step 6:** Sacá capturas de compu y celular para el PR (antes: Patrimonio sin la solapa; después: Inversiones), sin montos reales a la vista en lo que vaya a GitHub.
