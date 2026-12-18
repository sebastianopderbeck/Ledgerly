# Historial propio de precios — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que un instrumento de BYMA sin historial en data912 (TSM, PLTR, ASML, NU, ARM, SMCI…) se pueda cargar y se valúe solo, con cierres que Ledgerly guarda del precio en vivo.

**Architecture:** una función pura fecha cada precio en vivo (`server/src/fx/liveCloseDate.ts`). Una colección global `InstrumentClose` guarda los cierres propios. `closesFor` (`server/src/fx/ownCloses.ts`) arma la lista de cierres: historial de data912, y si viene vacío, el precio en vivo (guardado o no según `persist`) unido a los cierres propios, con data912 ganando en la misma fecha. La regeneración (`refreshInstruments.ts`) la usa con `persist: true`; la ruta de precio, con `persist: false`. El cliente no cambia.

**Tech Stack:** Express + Mongoose, Vitest + supertest + mongodb-memory-server (`withDb`), Bun.

**Spec:** `docs/superpowers/specs/2026-12-18-historial-propio-precios-design.md`

## Global Constraints

- Worktree `.claude/worktrees/historial-propio-precios`, rama `feat/historial-propio-precios`. Antes del primer test: `bun install --frozen-lockfile`.
- Tests: `bunx vitest run <archivo>` desde la raíz del worktree; typecheck: `bun run typecheck`. Los dos en verde al cerrar cada task.
- Sin comentarios en el código. Sin `any`. Nombres en castellano como el resto del módulo (`fecha`, `cierre`, `fuente`).
- Fixtures sin datos reales: precios y cantidades inventados. Tickers públicos (`TSM`, `GGAL`, `AL30`) se pueden usar.
- Constantes: apertura de BYMA `BYMA_OPEN_HOUR = 11` en `AR_TIME_ZONE` (`"America/Argentina/Buenos_Aires"`, de `server/src/trading/zonedTime.ts`). `PRICE_MAX_AGE_DAYS = 7` no cambia.
- Textos que no cambian: «Ese instrumento no tiene precios para esa fecha» (404), «No se pudo consultar la fuente de precios» (503).
- Solo fuentes de BYMA (`bonos`, `acciones`, `cedears`). Cripto no cambia. El cliente no cambia.
- Commits: uno por task, `feat(server): …` / `docs: …` en castellano, sin trailers ni mención de Claude, con pathspec explícito. Se hacen al final, en orden, **después del OK del usuario**, y se pushea la rama. Nunca a `main`.

## Review Focus

- Un ticker que falta en la lista en vivo o viene con `c = 0`: no se captura nada y no rompe; sin cierres, 404 en la ruta y `pendiente` en la regeneración. Test en Task 3.
- Un activo cripto con historial vacío (par inválido en Binance): no pide la lista en vivo ni toca la base. Test en Task 3.
- Dos activos con el mismo ticker sin historial en una corrida (dos usuarios o dos brokers): una sola consulta en vivo y una sola fila. Test en Task 4.
- El cron corre con la lista en vivo caída sobre un ticker que ya tiene cierres propios: valúa con lo guardado y no pierde valuaciones. Test en Task 4.
- La misma fecha capturada dos veces (el botón a la tarde, el cron a la mañana, los crons del fin de semana): queda una fila con el último precio, sin error de clave duplicada. Test en Task 2.

---

### Task 1: Fecha de un precio en vivo

**Files:**
- Create: `server/src/fx/liveCloseDate.ts`
- Test: `server/src/fx/liveCloseDate.test.ts`

**Interfaces:**
- Consumes: `argentinaDate(at: Date): string` y `AR_TIME_ZONE` de `server/src/trading/zonedTime.ts`; `addDays(iso: string, days: number): string` de `server/src/stats/months.ts`.
- Produces: `BYMA_OPEN_HOUR = 11`; `liveCloseDate(at: Date): string` (ISO `YYYY-MM-DD`).

- [ ] **Step 1: Write the failing tests**

```ts
describe("liveCloseDate", () => {
  it("un día hábil desde las 11:00 es ese día", () => {
    expect(liveCloseDate(new Date("2026-12-17T14:00:00Z"))).toBe("2026-12-17");
  });
  it("un día hábil antes de las 11:00 es el día hábil anterior", () => {
    expect(liveCloseDate(new Date("2026-12-17T13:59:00Z"))).toBe("2026-12-16");
    expect(liveCloseDate(new Date("2026-12-21T10:00:00Z"))).toBe("2026-12-18");
    expect(liveCloseDate(new Date("2026-12-21T03:30:00Z"))).toBe("2026-12-18");
  });
  it("sábado y domingo son el viernes", () => {
    expect(liveCloseDate(new Date("2026-12-19T13:00:00Z"))).toBe("2026-12-18");
    expect(liveCloseDate(new Date("2026-12-19T18:00:00Z"))).toBe("2026-12-18");
    expect(liveCloseDate(new Date("2026-12-20T10:00:00Z"))).toBe("2026-12-18");
  });
  it("la noche de Argentina que en UTC ya es el día siguiente", () => {
    expect(liveCloseDate(new Date("2026-12-19T01:30:00Z"))).toBe("2026-12-18");
    expect(liveCloseDate(new Date("2026-12-17T02:30:00Z"))).toBe("2026-12-16");
  });
});
```

- [ ] **Step 2: Run** `bunx vitest run server/src/fx/liveCloseDate.test.ts` — Expected: FAIL (módulo inexistente).

- [ ] **Step 3: Implement `liveCloseDate(at: Date): string`**

Fecha y hora en `AR_TIME_ZONE` (hora con un `Intl.DateTimeFormat` `hourCycle: "h23"`; día de la semana con `getUTCDay()` de `${fecha}T00:00:00Z`). Regla del diseño: sábado → `fecha − 1`; domingo → `fecha − 2`; lunes a viernes con hora `≥ BYMA_OPEN_HOUR` → `fecha`; lunes antes de las 11 → `fecha − 3`; martes a viernes antes de las 11 → `fecha − 1`.

- [ ] **Step 4: Run** el test del Step 2 — Expected: PASS. `bun run typecheck` en verde.

- [ ] **Step 5: Commit (al final, con el OK del usuario)** `git add server/src/fx/liveCloseDate.ts server/src/fx/liveCloseDate.test.ts` — `feat(server): fecha del cierre que representa un precio en vivo`

---

### Task 2: Cierres propios guardados y unión con data912

**Files:**
- Modify: `server/src/db/models.ts` (schema, tipo y modelo nuevos; **no** entra en la lista de `userScoped`)
- Modify: `server/src/stats/instrumentValuations.ts` (suma `mergeCloses`)
- Modify: `server/src/fx/instrumentPrices.ts` (exporta `BymaSource` e `isBymaSource`, que hoy son locales)
- Create: `server/src/fx/ownCloses.ts`
- Test: `server/src/stats/instrumentValuations.test.ts`, `server/src/fx/ownCloses.test.ts`

**Interfaces:**
- Produces:
  - `InstrumentCloseModel: Model<InstrumentCloseDoc>` (nombre `"InstrumentClose"`), schema `{ fuente: String enum ["bonos","acciones","cedears"] required, ticker: String required, fecha: String required, cierre: Number required }`, índice único `{ fuente: 1, ticker: 1, fecha: 1 }`.
  - `export type BymaSource = Exclude<InstrumentSource, "cripto">` y `export const isBymaSource` en `instrumentPrices.ts`.
  - `mergeCloses(remote: DailyClose[], own: DailyClose[]): DailyClose[]`: pura; en la misma `fecha` gana `remote`; resultado ordenado por `fecha` ascendente.
  - `readOwnCloses(fuente: BymaSource, ticker: string): Promise<DailyClose[]>`: ordenados por `fecha` ascendente, solo `{ fecha, cierre }`.
  - `saveOwnClose(fuente: BymaSource, ticker: string, close: DailyClose): Promise<void>`: `updateOne(..., { $set: { cierre } }, { upsert: true })`.

- [ ] **Step 1: Write the failing tests**

En `instrumentValuations.test.ts`:

```ts
it("mergeCloses: data912 gana en la misma fecha y los propios cubren el resto", () => {
  expect(mergeCloses(
    [{ fecha: "2026-12-01", cierre: 100 }, { fecha: "2026-12-03", cierre: 110 }],
    [{ fecha: "2026-11-30", cierre: 90 }, { fecha: "2026-12-01", cierre: 999 }, { fecha: "2026-12-02", cierre: 105 }],
  )).toEqual([
    { fecha: "2026-11-30", cierre: 90 }, { fecha: "2026-12-01", cierre: 100 },
    { fecha: "2026-12-02", cierre: 105 }, { fecha: "2026-12-03", cierre: 110 },
  ]);
});
```

En `ownCloses.test.ts` (con `withDb()`):

```ts
it("saveOwnClose pisa la misma fecha", async () => {
  await saveOwnClose("cedears", "TSM", { fecha: "2026-12-17", cierre: 100 });
  await saveOwnClose("cedears", "TSM", { fecha: "2026-12-17", cierre: 105 });
  await saveOwnClose("cedears", "TSM", { fecha: "2026-12-16", cierre: 98 });
  expect(await readOwnCloses("cedears", "TSM")).toEqual([
    { fecha: "2026-12-16", cierre: 98 }, { fecha: "2026-12-17", cierre: 105 },
  ]);
  expect(await InstrumentCloseModel.countDocuments()).toBe(2);
});

it("readOwnCloses solo trae esa fuente y ese ticker", async () => {
  await saveOwnClose("cedears", "TSM", { fecha: "2026-12-17", cierre: 100 });
  await saveOwnClose("cedears", "NU", { fecha: "2026-12-17", cierre: 50 });
  await saveOwnClose("acciones", "TSM", { fecha: "2026-12-17", cierre: 70 });
  expect(await readOwnCloses("cedears", "TSM")).toEqual([{ fecha: "2026-12-17", cierre: 100 }]);
});
```

- [ ] **Step 2: Run** `bunx vitest run server/src/stats/instrumentValuations.test.ts server/src/fx/ownCloses.test.ts` — Expected: FAIL (`mergeCloses`, `saveOwnClose`, `InstrumentCloseModel` no existen).

- [ ] **Step 3: Implement** el modelo, `mergeCloses`, `readOwnCloses` y `saveOwnClose` con las firmas de Interfaces, y exportar `BymaSource` / `isBymaSource`.

- [ ] **Step 4: Run** los tests del Step 2 — Expected: PASS. `bun run typecheck` en verde.

- [ ] **Step 5: Commit (al final)** `git add server/src/db/models.ts server/src/stats/instrumentValuations.ts server/src/stats/instrumentValuations.test.ts server/src/fx/instrumentPrices.ts server/src/fx/ownCloses.ts server/src/fx/ownCloses.test.ts` — `feat(server): cierres propios de instrumentos y su unión con data912`

---

### Task 3: Armado de cierres con el precio en vivo

**Files:**
- Modify: `server/src/fx/ownCloses.ts`
- Test: `server/src/fx/ownCloses.test.ts` (mockear `./instrumentPrices.js` con `importOriginal` y `fetchInstrumentHistory: vi.fn()`)

**Interfaces:**
- Consumes: `fetchInstrumentHistory`, `isBymaSource` (Task 2), `liveCloseDate` (Task 1), `readOwnCloses`, `saveOwnClose`, `mergeCloses` (Task 2).
- Produces:

```ts
export interface ClosesRequest {
  fuente: InstrumentSource;
  ticker: string;
  desde: string;
  at: Date;
  persist: boolean;
  livePrice: () => Promise<number | null>;
}
export const closesFor: (request: ClosesRequest) => Promise<DailyClose[]>;
```

Comportamiento, en orden:
1. `remote = await fetchInstrumentHistory(fuente, ticker, desde)`; sus errores se propagan.
2. Cripto: devuelve `remote` sin tocar la base ni llamar a `livePrice`.
3. Solo si `remote` está vacío: `await livePrice()` (sus errores se propagan). Si es un número finito `> 0`, la captura es `{ fecha: liveCloseDate(at), cierre: precio }`.
4. Con captura y `persist`: `saveOwnClose`.
5. Devuelve `mergeCloses(remote, propios)`, donde `propios` = `readOwnCloses` con la captura reemplazando la fila de su misma fecha (así la ruta, que no guarda, ve el precio nuevo).

- [ ] **Step 1: Write the failing tests** (`AT = new Date("2026-12-17T15:00:00Z")`, jueves 12:00 en Argentina)

```ts
it("sin historial guarda el precio en vivo con la fecha de la captura", async () => {
  vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
  const closes = await closesFor({ fuente: "cedears", ticker: "TSM", desde: "2026-12-17", at: AT, persist: true, livePrice: async () => 150 });
  expect(closes).toEqual([{ fecha: "2026-12-17", cierre: 150 }]);
  expect(await readOwnCloses("cedears", "TSM")).toEqual([{ fecha: "2026-12-17", cierre: 150 }]);
});

it("sin persistir suma el precio en vivo a lo guardado pero no escribe", async () => {
  await saveOwnClose("cedears", "TSM", { fecha: "2026-12-16", cierre: 140 });
  await saveOwnClose("cedears", "TSM", { fecha: "2026-12-17", cierre: 145 });
  vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
  const closes = await closesFor({ fuente: "cedears", ticker: "TSM", desde: "2026-12-16", at: AT, persist: false, livePrice: async () => 150 });
  expect(closes).toEqual([{ fecha: "2026-12-16", cierre: 140 }, { fecha: "2026-12-17", cierre: 150 }]);
  expect(await readOwnCloses("cedears", "TSM")).toEqual([{ fecha: "2026-12-16", cierre: 140 }, { fecha: "2026-12-17", cierre: 145 }]);
});

it("con historial de data912 no pide el precio en vivo ni escribe", async () => {
  const livePrice = vi.fn(async () => 150);
  vi.mocked(fetchInstrumentHistory).mockResolvedValue([{ fecha: "2026-12-16", cierre: 120 }]);
  expect(await closesFor({ fuente: "cedears", ticker: "AAPL", desde: "2026-12-16", at: AT, persist: true, livePrice }))
    .toEqual([{ fecha: "2026-12-16", cierre: 120 }]);
  expect(livePrice).not.toHaveBeenCalled();
  expect(await InstrumentCloseModel.countDocuments()).toBe(0);
});

it("un ticker que falta en la lista en vivo o viene en cero no captura", async () => {
  await saveOwnClose("cedears", "TSM", { fecha: "2026-12-16", cierre: 140 });
  vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
  for (const price of [null, 0]) {
    expect(await closesFor({ fuente: "cedears", ticker: "TSM", desde: "2026-12-16", at: AT, persist: true, livePrice: async () => price }))
      .toEqual([{ fecha: "2026-12-16", cierre: 140 }]);
  }
  expect(await InstrumentCloseModel.countDocuments()).toBe(1);
});

it("cripto sin historial no pide el precio en vivo ni toca la base", async () => {
  const livePrice = vi.fn(async () => 150);
  vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
  expect(await closesFor({ fuente: "cripto", ticker: "XYZ", desde: "2026-12-16", at: AT, persist: true, livePrice })).toEqual([]);
  expect(livePrice).not.toHaveBeenCalled();
  expect(await InstrumentCloseModel.countDocuments()).toBe(0);
});

it("los errores del historial y del precio en vivo se propagan", async () => {
  vi.mocked(fetchInstrumentHistory).mockRejectedValueOnce(new PriceSourceError("caída"));
  await expect(closesFor({ fuente: "cedears", ticker: "TSM", desde: "2026-12-16", at: AT, persist: true, livePrice: async () => 150 }))
    .rejects.toBeInstanceOf(PriceSourceError);
  vi.mocked(fetchInstrumentHistory).mockResolvedValue([]);
  await expect(closesFor({ fuente: "cedears", ticker: "TSM", desde: "2026-12-16", at: AT, persist: true, livePrice: async () => { throw new PriceSourceError("caída"); } }))
    .rejects.toBeInstanceOf(PriceSourceError);
});
```

- [ ] **Step 2: Run** `bunx vitest run server/src/fx/ownCloses.test.ts` — Expected: FAIL (`closesFor` no existe).

- [ ] **Step 3: Implement `closesFor`** según Interfaces.

- [ ] **Step 4: Run** el test del Step 2 — Expected: PASS. `bun run typecheck` en verde.

- [ ] **Step 5: Commit (al final)** `git add server/src/fx/ownCloses.ts server/src/fx/ownCloses.test.ts` — `feat(server): cierres de un instrumento con el precio en vivo cuando data912 no tiene historial`

---

### Task 4: La regeneración captura y usa los cierres propios

**Files:**
- Modify: `server/src/import/refreshInstruments.ts`
- Modify: `server/src/http/routes/cron.ts` (pasa `now: at` con `const at = now()`, y `hoy` sale de `at`)
- Test: `server/src/import/refreshInstruments.test.ts`, `server/src/http/routes/cron.test.ts`

**Interfaces:**
- Consumes: `closesFor` (Task 3), `InstrumentCloseModel`, `saveOwnClose` (Task 2).
- Produces: `RegenerationOptions { hoy: string; live: boolean; now?: Date }`; `createRegenerationContext({ hoy, live, now = new Date() })`. `RegenerationContext` no cambia de forma.

Cambios:
- La lista en vivo por fuente sigue memoizada una vez por corrida y la comparten dos lecturas: `livePrice(asset)` (igual que hoy, `null` con `live: false` o si falla) y una cotización para la captura que **no** depende de `live` y devuelve `null` si la lista falla.
- `history(asset)` sigue memoizado con la misma clave y llama a `closesFor({ fuente, ticker, desde, at: now, persist: true, livePrice: <cotización para la captura> })`.
- `netWorth.ts` y `refreshMacroData.ts` no cambian: usan el `now` por defecto.

- [ ] **Step 1: Write the failing tests**

En `refreshInstruments.test.ts` (activo `cedears`/`TSM` con `cantidadInicial: 10`; precios inventados):

- `"un ticker sin historial guarda el precio en vivo y se valúa con él, también sin live"`: historial `[]`, `fetchLivePrices` → `Map([["TSM", 150]])`, `desde: "2026-12-17"`, contexto `{ hoy: "2026-12-17", live: false, now: new Date("2026-12-17T15:00:00Z") }`, `markPending: true` → devuelve `true`; `valuaciones` `[{ fecha: "2026-12-17", monto: 1500 }]`; `ultimoPrecio` `{ fecha: "2026-12-17", precio: 150 }`; `pendiente` `false`; `readOwnCloses("cedears", "TSM")` → `[{ fecha: "2026-12-17", cierre: 150 }]`.
- `"una segunda captura de la misma fecha pisa la primera"`: lo mismo con dos contextos (`now` 15:00Z con 150 y 20:00Z con 155) → una sola fila, `cierre: 155`, y la última valuación `1550`.
- `"con la lista en vivo caída valúa con los cierres ya guardados"`: `saveOwnClose("cedears", "TSM", { fecha: "2026-12-16", cierre: 140 })`, historial `[]`, `fetchLivePrices` rechaza `PriceSourceError`, `desde: "2026-12-16"`, `{ hoy: "2026-12-17", live: false, now: new Date("2026-12-17T10:00:00Z") }` → `true`; `valuaciones` `[{ fecha: "2026-12-16", monto: 1400 }, { fecha: "2026-12-17", monto: 1400 }]`.
- `"sin historial ni precio en vivo queda pendiente si se pide"`: historial `[]`, `fetchLivePrices` → `new Map()`, `markPending: true` → `false` y `pendiente: true`.
- `"un ticker con historial no escribe cierres propios"`: `history` de siempre (GGAL), `live: false` → `fetchLivePrices` no llamado y `InstrumentCloseModel.countDocuments()` → `0`.
- `"dos activos con el mismo ticker sin historial: una consulta en vivo y una fila"`: dos activos TSM de `USER_ID` y `OTHER_USER_ID`, `refreshInstrumentAssets({}, { hoy: "2026-12-17", live: false, now: new Date("2026-12-17T15:00:00Z") })` → `{ updated: 2, failed: 0 }`, `fetchLivePrices` llamado una vez, una fila.

En `cron.test.ts`, el test `"corre todos los días…"` pasa a esperar `refreshInstrumentAssets` llamado con `({}, { hoy: "2026-10-25", live: false, now: OUTSIDE })`.

- [ ] **Step 2: Run** `bunx vitest run server/src/import/refreshInstruments.test.ts server/src/http/routes/cron.test.ts` — Expected: FAIL en los tests nuevos y en el del cron.

- [ ] **Step 3: Implement** los cambios de Interfaces en `refreshInstruments.ts` y `cron.ts`.

- [ ] **Step 4: Run** el comando del Step 2 — Expected: PASS, incluidos los tests que ya existían. `bun run typecheck` en verde.

- [ ] **Step 5: Commit (al final)** `git add server/src/import/refreshInstruments.ts server/src/import/refreshInstruments.test.ts server/src/http/routes/cron.ts server/src/http/routes/cron.test.ts` — `feat(server): la regeneración guarda y usa cierres propios de los tickers sin historial`

---

### Task 5: La ruta de precio usa el precio en vivo sin guardarlo

**Files:**
- Modify: `server/src/http/routes/instruments.ts`
- Test: `server/src/http/routes/instruments.test.ts` (sumar `fetchLivePrices: vi.fn()` al mock de `../../fx/instrumentPrices.js` y resetearlo en `beforeEach`)

**Interfaces:**
- Consumes: `closesFor` (Task 3), `fetchLivePrices`, `InstrumentCloseModel`.
- Cambio: `historial` sale de `closesFor({ fuente, ticker, desde: fecha, at: new Date(), persist: false, livePrice: async () => (await fetchLivePrices(fuente)).get(ticker) ?? null })`, con el mismo `.catch` que convierte `PriceSourceError` en 503. El resto de la ruta no cambia.

- [ ] **Step 1: Write the failing tests**

La hora fija del archivo es `2026-12-04T12:00:00Z` (viernes 09:00 en Argentina), así que el precio en vivo queda con fecha `"2026-12-03"`. URL `/api/net-worth/instruments/cedears/TSM/price?…`; historial `[]` salvo que se diga otra cosa.

- Cambiar `"un ticker sin historial responde 404"` a `"un ticker sin historial ni precio en vivo responde 404"`: `fetchLivePrices` → `new Map()`; mismo 404 y mismo texto.
- `"un CEDEAR sin historial usa el precio en vivo y no guarda nada"`: `fetchLivePrices` → `Map([["TSM", 150]])`, `fecha=2026-12-04&moneda=ARS` → 200 `{ fecha: "2026-12-03", precio: 150, unidad: 1 }`; `InstrumentCloseModel.countDocuments()` → `0`.
- `"una fecha con cierre propio guardado responde con ese cierre"`: `InstrumentCloseModel.create({ fuente: "cedears", ticker: "TSM", fecha: "2026-12-01", cierre: 140 })`, `fetchLivePrices` → `Map([["TSM", 150]])`, `fecha=2026-12-01&moneda=ARS` → 200 `{ fecha: "2026-12-01", precio: 140, unidad: 1 }`.
- `"una fecha anterior a la primera captura responde 404"`: `fetchLivePrices` → `Map([["TSM", 150]])`, `fecha=2026-11-20&moneda=ARS` → 404.
- `"la lista en vivo caída responde 503"`: `fetchLivePrices` rechaza `PriceSourceError` → 503 «No se pudo consultar la fuente de precios».

- [ ] **Step 2: Run** `bunx vitest run server/src/http/routes/instruments.test.ts` — Expected: FAIL en los tests nuevos.

- [ ] **Step 3: Implement** el cambio de Interfaces en `instruments.ts`.

- [ ] **Step 4: Run** el test del Step 2 — Expected: PASS, incluidos los que ya existían. `bun run typecheck` en verde.

- [ ] **Step 5: Commit (al final)** `git add server/src/http/routes/instruments.ts server/src/http/routes/instruments.test.ts` — `feat(server): el precio de un instrumento sin historial sale del precio en vivo`

---

### Task 6: Verificación completa y prueba contra data912

**Files:** ninguno del repo. El script de prueba va al scratchpad de la sesión y no se commitea.

- [ ] **Step 1:** `bunx vitest run` y `bun run typecheck` en el worktree. Expected: todo en verde.
- [ ] **Step 2:** Script desechable con `tsx`, usando un Mongo en memoria (`MongoMemoryServer` + `mongoose.connect`) y la red real. Llama a `closesFor({ fuente: "cedears", ticker: "TSM", desde: <hoy UTC>, at: new Date(), persist: true, livePrice: async () => (await fetchLivePrices("cedears")).get("TSM") ?? null })`. Expected: una sola fila con `fecha === liveCloseDate(new Date())` y `cierre > 0`. Con `AAPL` la lista viene del historial de data912 y no se guarda nada.
- [ ] **Step 3:** Commit de la documentación (al final, con el OK del usuario): `git add docs/superpowers/specs/2026-12-18-historial-propio-precios-design.md docs/superpowers/plans/2026-12-18-historial-propio-precios.md` — `docs: diseño y plan del historial propio de precios`. Después, los commits de las Tasks 1 a 5 en orden y `git push -u origin feat/historial-propio-precios`.
