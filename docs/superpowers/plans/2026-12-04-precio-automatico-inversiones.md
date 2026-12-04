# Precio automático de inversiones — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que una inversión de bonos, acciones o cripto pueda seguir un instrumento (AL30, GGAL, BTC…): el usuario anota monto y fecha, la app propone la cantidad con el precio del día y el valor se regenera solo con el historial de precios.

**Architecture:** enfoque 1 del diseño. `ManualAsset` suma `instrumento` y `movimientos[].cantidad`. Una función pura (`server/src/stats/instrumentValuations.ts`) arma las valuaciones con tenencia × cierre (convertido con el MEP de cada fecha). Un orquestador (`server/src/import/refreshInstruments.ts`) baja precios (`server/src/fx/instrumentPrices.ts`) y reescribe `valuaciones` en cada alta o corrección, en el cron diario y con el botón de actualizar datos. El puente, Patrimonio y los avisos siguen leyendo `valuaciones`. En el cliente, la propuesta de cantidad y los textos viven en `client/src/instruments.ts`; los componentes solo dibujan.

**Tech Stack:** Express + Mongoose, zod (`@ledgerly/shared`), React 18 + MUI 6, TanStack Query, Vitest + Testing Library + supertest + mongodb-memory-server (`withDb`), Bun.

**Spec:** `docs/superpowers/specs/2026-12-04-precio-automatico-inversiones-design.md`

## Global Constraints

- Trabajar en el worktree `.claude/worktrees/precio-automatico` (rama `feat/precio-automatico-inversiones`). Antes del primer test: `bun install --frozen-lockfile`.
- Tests: `bunx vitest run <archivo>` desde la raíz del worktree; typecheck: `bun run typecheck`. Los dos en verde antes de cada commit.
- Sin comentarios en el código. Componentes `const X = ({ ... }) => ...` con props destructuradas en la firma (defaults ahí) e interfaces para las props. Sin `any`. Sin índices como `key`. Filtros, mapeos y condiciones antes del `return`. Hooks propios si la lógica pasa de 15 líneas.
- Dominio del cliente sin React, con spec al lado; componentes solo con JSX, estado de UI y eventos.
- Tests de cliente con varios renders: `afterEach(() => cleanup())`. DataGrid no se toca.
- Fixtures sin datos reales: montos, cantidades y precios inventados. Los tickers públicos (`GGAL`, `AL30`, `BTC`) se pueden usar.
- Commits atómicos `feat(shared|server|client): …` en castellano, sin trailers ni mención de Claude, con pathspec explícito (`git add <archivos>`), y `git push` de la rama. Nunca a `main`.
- Textos exactos del diseño:
  - «Sin instrumento (valor a mano)», «Instrumento», «Cantidad»
  - «El valor de esta inversión se calcula solo»
  - «Vendés más de lo que tenías a esa fecha»
  - «falta actualizar el precio; el último cambio todavía no está en el valor»
  - «Se guardó; el precio se actualiza cuando la fuente responda»
  - «Los pagos de renta y amortización todavía no se descuentan: el día de pago el valor baja»
- Constantes del diseño: unidad de precio 100 para `bonos` y 1 para el resto; antigüedad máxima de un cierre `PRICE_MAX_AGE_DAYS = 7`; `valor_viejo` de inversiones con instrumento a los 7 días de `ultimoPrecio.fecha` (las manuales siguen con 30); caché de opciones de instrumentos de 10 minutos.
- URLs: `https://data912.com/historical/{bonds|stocks|cedears}/{ticker}`, `https://data912.com/live/{arg_bonds|arg_stocks|arg_cedears}`, `https://data-api.binance.vision/api/v3/klines?symbol={BASE}USDT&interval=1d&startTime={ms}&limit=1000`, `https://data-api.binance.vision/api/v3/ticker/price`.

## Review Focus

- Inversión en dólares sobre un ticker de BYMA (o cripto en pesos): el precio se convierte con el MEP **de la fecha valuada**, nunca se usa el nativo sin convertir. Test en Task 2.
- Fechas valuadas en fin de semana o feriado, y huecos de más de 7 días sin cierre: se usa el último cierre a 7 días o menos; si no hay, la fecha (también `hoy`) no se genera. Tests en Task 2.
- La fuente cae justo al guardar un aporte: el aporte se guarda, las valuaciones quedan como estaban, el activo queda `pendiente` y aparece `precio_pendiente`; la próxima regeneración exitosa lo limpia. Tests en Tasks 4, 5 y 7.
- data912 responde 200 con `{"Error": "..."}`: es «sin datos» (historial vacío, 404 en el precio), no un error 500. Tests en Tasks 3 y 6.
- Corregir o borrar un aporte que deja una venta posterior sin tenencia: 400 y no se guarda nada. Tests en Task 5.

---

### Task 1: Schemas compartidos y tenencia

**Files:**
- Modify: `shared/src/dtos.ts`
- Create: `shared/src/instruments.ts`
- Modify: `shared/src/index.ts` (exportar `./instruments.js`)
- Test: `shared/src/dtos.test.ts`, `shared/src/instruments.test.ts`

**Interfaces:**
- Produces (en `dtos.ts`):
  - `instrumentSourceSchema = z.enum(["bonos", "acciones", "cedears", "cripto"])` → `InstrumentSource`
  - `INSTRUMENT_PRICE_UNIT: Record<InstrumentSource, number>` (`bonos: 100`, resto `1`)
  - `INSTRUMENT_NATIVE_CURRENCY: Record<InstrumentSource, Currency>` (`cripto: "USD"`, resto `"ARS"`)
  - `INSTRUMENT_SOURCES_BY_CLASS: Record<InvestmentClass, InstrumentSource[]>` (`bonos: ["bonos"]`, `acciones: ["acciones", "cedears"]`, `cripto: ["cripto"]`)
  - `tickerSchema = z.string().trim().toUpperCase().pipe(z.string().regex(/^[A-Z0-9.]{1,15}$/))`
  - `instrumentLastPriceSchema = { fecha: isoDate, precio: positive }` → `InstrumentLastPrice`. `precio` es el **precio cotizado** (por `INSTRUMENT_PRICE_UNIT[fuente]` unidades) en la moneda del activo.
  - `assetInstrumentSchema = { ticker, fuente, cantidadInicial: nonnegative, desde: isoDate, ultimoPrecio: nullable, pendiente: boolean }` → `AssetInstrumentDTO`
  - `instrumentInputSchema = { ticker, fuente, cantidad: positive }.strict()` → `InstrumentInputDTO`
  - `investmentMovementDtoSchema` + `cantidad: z.number().positive().nullable()`; create y update + `cantidad: z.number().positive().optional()`
  - `manualAssetDtoSchema` + `instrumento: assetInstrumentSchema.nullable()`
  - `manualAssetCreateSchema` + `instrumento: instrumentInputSchema.optional()`; en el `superRefine`, issue en `["instrumento"]` con «Instrumento inválido» si no es `inversion`, no tiene clase o la fuente no está en `INSTRUMENT_SOURCES_BY_CLASS[clase]`
  - `manualAssetUpdateSchema` + `cantidadInicial: z.number().nonnegative().optional()`
  - `investmentWarningSchema` + `"precio_pendiente"`
  - `instrumentOptionDtoSchema = { ticker: string, fuente }` → `InstrumentOptionDTO`
  - `instrumentPriceDtoSchema = { fecha: isoDate, precio: positive, unidad: positive }` → `InstrumentPriceDTO` (precio cotizado en la moneda pedida)
- Produces (en `instruments.ts`):
  - `type InstrumentAsset = ManualAssetDTO & { instrumento: AssetInstrumentDTO }`
  - `isInstrumentAsset(asset: ManualAssetDTO): asset is InstrumentAsset`
  - `holdingOn(asset: InstrumentAsset, fecha: string): number`: `cantidadInicial` si `fecha ≥ desde`, más las cantidades de aportes con `fecha ≤ fecha`, menos las de retiros con `fecha ≤ fecha`
  - `firstOversold(asset: InstrumentAsset): string | null`: la primera fecha de movimiento en la que la tenencia queda `< -1e-9`

- [ ] **Step 1: Write the failing tests**

En `instruments.test.ts` (activo armado a mano con `instrumento: { ticker: "GGAL", fuente: "acciones", cantidadInicial: 10, desde: "2026-01-01", ultimoPrecio: null, pendiente: false }`):
- `holdingOn suma la inicial, los aportes y resta los retiros hasta la fecha`: con aporte de 5 el `2026-03-01` y retiro de 3 el `2026-06-01` → `holdingOn(a, "2025-12-31") === 0`, `"2026-01-01" → 10`, `"2026-03-01" → 15`, `"2026-07-01" → 12`.
- `firstOversold devuelve la primera fecha sin tenencia`: retiro de 20 el `2026-02-01` → `"2026-02-01"`; sin ventas → `null`.
- `firstOversold tolera decimales de cripto`: aporte `0.1` y aporte `0.2`, retiro `0.3` → `null`.

En `dtos.test.ts`:
- `el alta con instrumento exige inversión y una fuente de su clase`: `{ tipo: "inversion", clase: "acciones", instrumento: { ticker: "ggal", fuente: "cedears", cantidad: 3 } }` parsea con `ticker === "GGAL"`; con `clase: "bonos"` y fuente `"acciones"` falla en `["instrumento"]`; con `tipo: "ahorro"` falla.
- `un movimiento acepta cantidad positiva`: `cantidad: 0` falla, `cantidad: 0.5` parsea.

- [ ] **Step 2: Run tests to verify they fail**

Run: `bunx vitest run shared/src`
Expected: FAIL (no existen `instruments.ts` ni los campos nuevos).

- [ ] **Step 3: Implement the schemas in `shared/src/dtos.ts` and the helpers in `shared/src/instruments.ts`**

Los tipos nuevos van en el bloque de `export type … = z.infer<…>` del final de `dtos.ts`.

- [ ] **Step 4: Run tests and typecheck**

Run: `bunx vitest run shared/src && bun run typecheck`
Expected: PASS. El typecheck puede marcar usos en server y client de `ManualAssetDTO` sin `instrumento` o de movimientos sin `cantidad`. Corregirlos con el mínimo que compile: en `toManualAssetDTO` (`server/src/http/mappers.ts`), `instrumento: null` y `cantidad: movimiento.cantidad ?? null`; en las fixtures de tests, los campos nuevos en `null`. El mapper real se completa en la Task 4.

- [ ] **Step 5: Commit**

```bash
git add shared/src/dtos.ts shared/src/dtos.test.ts shared/src/instruments.ts shared/src/instruments.test.ts shared/src/index.ts <archivos tocados por el typecheck>
git commit -m "feat(shared): instrumento, cantidad y tenencia de inversiones"
```

### Task 2: Generación pura de valuaciones

**Files:**
- Create: `server/src/stats/instrumentValuations.ts`
- Test: `server/src/stats/instrumentValuations.test.ts`

**Interfaces:**
- Consumes: `InstrumentAsset`, `holdingOn`, `INSTRUMENT_PRICE_UNIT`, `INSTRUMENT_NATIVE_CURRENCY` (Task 1); `daysBetween` de `server/src/stats/months.ts`.
- Produces:
  - `PRICE_MAX_AGE_DAYS = 7`
  - `interface DailyClose { fecha: string; cierre: number }` (precio cotizado en moneda nativa)
  - `valuationDates(asset: InstrumentAsset, hoy: string): string[]`: `desde`, cada fecha de movimiento `≥ desde`, cada último día de mes `> desde` y `≤ hoy`, y `hoy`; ordenadas y sin repetir
  - `closeOn(cierres: DailyClose[], fecha: string): DailyClose | null`: el último con `fecha ≤ fecha` y `daysBetween(cierre.fecha, fecha) ≤ 7`
  - `needsMep(asset: InstrumentAsset): boolean`: la moneda del activo difiere de la nativa
  - `interface InstrumentValuationInput { asset: InstrumentAsset; cierres: DailyClose[]; mep: Map<string, number>; hoy: string; precioActual: number | null }`
  - `interface InstrumentValuationResult { valuaciones: AssetValuationDTO[]; ultimoPrecio: InstrumentLastPrice | null }`
  - `instrumentValuations(input: InstrumentValuationInput): InstrumentValuationResult`

Reglas que fija el diseño:
- Precio en `d`: `closeOn(cierres, d)`. Para `d === hoy` con `precioActual !== null`, ese precio fechado `hoy`.
- Conversión con el MEP **de `d`**: nativa ARS a USD divide; nativa USD a ARS multiplica. Si falta el MEP de `d`, la fecha no se genera.
- Valor = `holdingOn(asset, d) × precio / INSTRUMENT_PRICE_UNIT[fuente]`, redondeado a centavos.
- `ultimoPrecio` = `{ fecha: fecha del cierre usado (o hoy si fue precioActual), precio: precio convertido }` de la última fecha generada; `null` si no se generó ninguna.

- [ ] **Step 1: Write the failing tests**

Fixture: acción `GGAL`, ARS, `desde: "2026-10-15"`, `cantidadInicial: 0`, aporte de `10` el `2026-10-15` y aporte de `5` el `2026-11-10`; `hoy = "2026-12-04"`.
- `valuationDates incluye alta, movimientos, fines de mes y hoy`: `["2026-10-15", "2026-10-31", "2026-11-10", "2026-11-30", "2026-12-04"]`.
- `valúa tenencia por cierre en cada fecha`: cierres `{2026-10-15: 100, 2026-10-30: 110, 2026-11-10: 120, 2026-11-28: 130, 2026-12-03: 140}` → montos `[1000, 1100, 1800, 1950, 2100]` y `ultimoPrecio` `{ fecha: "2026-12-03", precio: 140 }`.
- `usa el precio actual para hoy`: igual con `precioActual: 150` → último monto `2250` y `ultimoPrecio` `{ fecha: "2026-12-04", precio: 150 }`.
- `un bono cotiza cada 100 nominales`: `fuente: "bonos"`, aporte `2000` el `2026-12-01`, cierre `50000` el `2026-12-01` → monto `1000000`.
- `convierte con el MEP de cada fecha`: activo `moneda: "USD"`, cierres en ARS `1500` (`2026-11-30`) y `1600` (`2026-12-03`), MEP `{2026-11-30: 1500, 2026-12-04: 1600}`, tenencia `10` desde el `2026-11-30` → montos `[10, 10]` y `ultimoPrecio.precio === 1`. Cripto en ARS (cierre USD `2`, MEP `1000`, tenencia `3`) → `6000`.
- `sin MEP para una fecha no la genera`: igual al anterior sin la entrada `2026-12-04` → solo la valuación del `2026-11-30`.
- `no estira un cierre de más de 7 días`: último cierre el `2026-11-20`, `hoy = "2026-12-04"` → no hay valuación del `2026-11-30` ni del `2026-12-04`; `ultimoPrecio.fecha === "2026-11-20"` si el `2026-11-20` quedó valuado (agregar un movimiento ese día).
- `sin cierres devuelve vacío`: `{ valuaciones: [], ultimoPrecio: null }`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `bunx vitest run server/src/stats/instrumentValuations.test.ts`
Expected: FAIL (módulo inexistente).

- [ ] **Step 3: Implement `server/src/stats/instrumentValuations.ts`**

- [ ] **Step 4: Run tests**

Run: `bunx vitest run server/src/stats/instrumentValuations.test.ts && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/src/stats/instrumentValuations.ts server/src/stats/instrumentValuations.test.ts
git commit -m "feat(server): valuaciones de una inversión por tenencia y cierre"
```

### Task 3: Fuentes de precio

**Files:**
- Create: `server/src/fx/instrumentPrices.ts`
- Test: `server/src/fx/instrumentPrices.test.ts` (con `vi.stubGlobal("fetch", …)` como `dollarRate.test.ts`)

**Interfaces:**
- Consumes: `DailyClose`, `PRICE_MAX_AGE_DAYS` (Task 2); `InstrumentSource`, `InvestmentClass`, `InstrumentOptionDTO`, `INSTRUMENT_SOURCES_BY_CLASS` (Task 1).
- Produces:
  - `class PriceSourceError extends Error`
  - `fetchInstrumentHistory(fuente: InstrumentSource, ticker: string, desde: string): Promise<DailyClose[]>`: `[]` si la fuente no conoce el ticker; lanza `PriceSourceError` si la red falla o hay un status no OK que no sea «símbolo inválido».
  - `fetchLivePrices(fuente: InstrumentSource): Promise<Map<string, number>>`: ticker → último precio (`c > 0` en BYMA; base de los pares `…USDT` en cripto). Lanza `PriceSourceError`.
  - `baseTickers(symbols: string[]): string[]`: descarta `X` si termina en `D` o `C` y `X` sin la última letra también está; ordena.
  - `fetchInstrumentOptions(clase: InvestmentClass): Promise<InstrumentOptionDTO[]>`: une las fuentes de la clase y ordena por ticker.
  - `createInstrumentOptionsCache(now: () => number = Date.now): (clase: InvestmentClass) => Promise<InstrumentOptionDTO[]>`: caché de 10 minutos por clase.

Detalles de las fuentes:
- BYMA: `bonos` → `bonds` / `arg_bonds`; `acciones` → `stocks` / `arg_stocks`; `cedears` → `cedears` / `arg_cedears`. El historial mapea `{ date, c }` a `{ fecha, cierre }`. Si el cuerpo no es un array (por ejemplo `{"Error": "..."}`), es `[]`.
- Binance: `startTime` = medianoche UTC de `desde` menos 7 días; pagina mientras la página traiga 1000 velas (siguiente `startTime` = `openTime` de la última + 1 día). `fecha` = día UTC de `openTime`, `cierre = Number(k[4])`. Un 400 con `code: -1121` es `[]`.

- [ ] **Step 1: Write the failing tests**

- `trae el historial de una acción de data912`: llama a `https://data912.com/historical/stocks/GGAL` y devuelve `[{ fecha: "2026-12-03", cierre: 4625 }]` desde `[{ date: "2026-12-03", c: 4625, o: 1 }]`.
- `un ticker desconocido es historial vacío aunque responda 200`: cuerpo `{"Error":"Nahh no tengo ese ticker loko"}` → `[]`.
- `la red caída lanza PriceSourceError`: `fetch` rechaza → `rejects.toBeInstanceOf(PriceSourceError)`; status 500 → igual.
- `pagina las velas de Binance`: primera respuesta con 1000 velas, segunda con 1 → 1001 cierres y dos llamadas; la URL lleva `symbol=BTCUSDT&interval=1d`.
- `un símbolo inválido de Binance es historial vacío`: 400 `{ code: -1121 }` → `[]`.
- `baseTickers saca las variantes en otra moneda`: `["AL30", "AL30D", "AL30C", "YPFD", "YPFDD", "AMD"]` → `["AL30", "AMD", "YPFD"]`.
- `las opciones de acciones juntan acciones y CEDEARs`: el resultado tiene `{ ticker: "GGAL", fuente: "acciones" }` y `{ ticker: "AAPL", fuente: "cedears" }`, ordenado.
- `la caché de opciones dura 10 minutos`: con `now` controlado, dos llamadas en el minuto 0 y el 9 hacen un `fetch` por lista; en el minuto 11, otro.

- [ ] **Step 2: Run tests to verify they fail**

Run: `bunx vitest run server/src/fx/instrumentPrices.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `server/src/fx/instrumentPrices.ts`**

- [ ] **Step 4: Run tests**

Run: `bunx vitest run server/src/fx/instrumentPrices.test.ts && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/src/fx/instrumentPrices.ts server/src/fx/instrumentPrices.test.ts
git commit -m "feat(server): precios de BYMA y cripto para inversiones"
```

### Task 4: Modelo y regeneración guardada

**Files:**
- Modify: `server/src/db/models.ts` (`manualAssetSchema`, `investmentMovementSchema`)
- Modify: `server/src/http/mappers.ts` (`toManualAssetDTO`)
- Create: `server/src/import/refreshInstruments.ts`
- Test: `server/src/import/refreshInstruments.test.ts` (con `withDb()`; `vi.mock("../fx/instrumentPrices.js")` y `vi.mock("../fx/dollarRate.js")`)

**Interfaces:**
- Consumes: Tasks 1–3; `createMepResolver`, `mepOnDates` (`server/src/fx/mepOnDate.ts`); `MacroSeriesModel` (serie `usd_mep`).
- Produces:
  - Modelo: `instrumento: { ticker, fuente, cantidadInicial, desde, ultimoPrecio: { fecha, precio } | null, pendiente }` (subdocumento `_id: false`, default `null`) y `movimientos[].cantidad: Number` opcional (`min: 0`).
  - `toManualAssetDTO` devuelve `instrumento` (o `null` en docs viejos) y `cantidad ?? null`.
  - `interface RegenerationContext { hoy: string; history: (asset: InstrumentAsset) => Promise<DailyClose[]>; livePrice: (asset: InstrumentAsset) => Promise<number | null>; mep: MepResolver }`
  - `createRegenerationContext(options: { hoy: string; live: boolean }): Promise<RegenerationContext>`. Carga la serie `usd_mep` una vez. Memoiza el historial por `fuente:ticker:desde` y los precios en vivo por fuente. Con `live: false`, `livePrice` devuelve siempre `null`. Un error del precio en vivo también da `null`, no es una falla.
  - `regenerateInstrumentAsset(doc: HydratedDocument<ManualAssetDoc>, context: RegenerationContext, options: { markPending: boolean }): Promise<boolean>`. Con éxito: reemplaza `valuaciones`, guarda `ultimoPrecio`, pone `pendiente: false` y devuelve `true`. Si hay `PriceSourceError` o no se genera ninguna valuación: no toca `valuaciones`, pone `pendiente: true` solo si `markPending` y devuelve `false`. Siempre hace `doc.save()`.
  - `refreshInstrumentAssets(filter: { userId?: Types.ObjectId }, options: { hoy: string; live: boolean }): Promise<{ updated: number; failed: number }>`: recorre en serie los activos con `instrumento` distinto de `null` y llama a `regenerateInstrumentAsset` con `markPending: false`.

- [ ] **Step 1: Write the failing tests**

- `un doc viejo sin instrumento ni cantidad se mapea con null`: `ManualAssetModel.collection.insertOne` sin esos campos → `toManualAssetDTO` da `instrumento: null` y `cantidad: null`.
- `regenera las valuaciones y limpia pendiente`: activo GGAL con `pendiente: true`, historial mockeado → `true`, `valuaciones` reemplazadas, `ultimoPrecio` guardado, `pendiente: false`.
- `si la fuente cae marca pendiente solo cuando se pide`: `fetchInstrumentHistory` rechaza con `PriceSourceError` → `false`; `valuaciones` iguales a las de antes; `pendiente` queda `true` con `markPending: true` y sin cambios con `false`.
- `con live usa el precio en vivo para hoy`: `fetchLivePrices` → `Map([["GGAL", 150]])` → `ultimoPrecio.fecha === hoy`.
- `refreshInstrumentAssets cuenta actualizadas y fallidas y baja cada historial una vez`: dos activos `GGAL` y uno `AL30` cuyo historial falla → `{ updated: 2, failed: 1 }`, `fetchInstrumentHistory` llamado una vez para `GGAL`. Un activo sin instrumento no se toca. Con `filter.userId` solo entran los activos de ese usuario.

- [ ] **Step 2: Run tests to verify they fail**

Run: `bunx vitest run server/src/import/refreshInstruments.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement the model, the mapper and `server/src/import/refreshInstruments.ts`**

Las fechas que necesitan MEP son las de `valuationDates` cuando `needsMep(asset)`. Se resuelven con `mepOnDates(context.mep, fechas)`.

- [ ] **Step 4: Run tests**

Run: `bunx vitest run server/src/import/refreshInstruments.test.ts server/src/http && bun run typecheck`
Expected: PASS (las rutas existentes siguen verdes).

- [ ] **Step 5: Commit**

```bash
git add server/src/db/models.ts server/src/http/mappers.ts server/src/import/refreshInstruments.ts server/src/import/refreshInstruments.test.ts
git commit -m "feat(server): guardar instrumento y regenerar sus valuaciones"
```

### Task 5: Altas y movimientos con instrumento

**Files:**
- Modify: `server/src/http/routes/netWorth.ts`
- Test: `server/src/http/routes/netWorthInstruments.test.ts` (nuevo, mismo armado que `netWorth.test.ts`; `vi.mock("../../fx/instrumentPrices.js")` con `PriceSourceError` real vía `importOriginal`)

**Interfaces:**
- Consumes: `regenerateInstrumentAsset`, `createRegenerationContext` (Task 4); `isInstrumentAsset`, `firstOversold` (Task 1).
- Produces (mensajes nuevos, exactos):
  - `VALUE_IS_AUTOMATIC = "El valor de esta inversión se calcula solo"` (409)
  - `QUANTITY_REQUIRED = "Falta la cantidad"` (400)
  - `OVERSOLD = "Vendés más de lo que tenías a esa fecha"` (400)
  - `BEFORE_START = "La fecha es anterior al alta de la inversión"` (400)
  - `INSTRUMENT_TYPE_LOCKED = "Tiene un instrumento: no se puede cambiar el tipo"` (409)
  - `CLASS_MISMATCH = "La clase no corresponde al instrumento"` (400)

Comportamiento:
- `POST /assets` con `instrumento`:
  - con `aporteInicial`, `cantidadInicial: 0` y el aporte del día lleva `cantidad`;
  - sin `aporteInicial`, `cantidadInicial = instrumento.cantidad`;
  - en los dos casos, `desde = valuacion.fecha`, `ultimoPrecio: null`, `pendiente: false`, y la valuación del body queda como valor provisorio.
  - Después regenera con `markPending: true` y responde 201.
- `POST`, `PATCH` y `DELETE` de movimientos, y `PATCH` con `cantidadInicial`, en un activo con instrumento: `cantidad` obligatoria en alta y corrección (`QUANTITY_REQUIRED`); `valor` rechazado (`INVALID_MOVEMENT`); fecha `< desde` → `BEFORE_START`. Se aplica el cambio en memoria, `firstOversold` distinto de `null` → `OVERSOLD` sin guardar. Si pasa, guarda, regenera con `markPending: true` y responde.
- En un activo sin instrumento: `cantidad` en un movimiento → `INVALID_MOVEMENT`; `cantidadInicial` → `INVALID_ASSET`.
- `PATCH /assets/:id` con `valuacion`, o `DELETE /assets/:id/valuations/:fecha`, en un activo con instrumento → 409 `VALUE_IS_AUTOMATIC`. Cambiar `tipo` → 409 `INSTRUMENT_TYPE_LOCKED`. Cambiar `clase` a una incompatible con la fuente → 400 `CLASS_MISMATCH`.

- [ ] **Step 1: Write the failing tests**

Historial mockeado de `GGAL`: cierre `100` el `2026-10-01` y `120` el `2026-10-02`; hoy `2026-10-03`.
- `el alta con aporte inicial guarda la cantidad y regenera`: `{ …, clase: "acciones", aporteInicial: true, instrumento: { ticker: "GGAL", fuente: "acciones", cantidad: 10 }, valuacion: { fecha: "2026-10-01", monto: 1000 } }` → 201, `movimientos[0].cantidad === 10`, `instrumento.cantidadInicial === 0`, última valuación `{ fecha: "2026-10-03", monto: 1200 }`.
- `el alta sin aporte inicial guarda la tenencia inicial`: → `instrumento.cantidadInicial === 10`, `movimientos` vacío.
- `si la fuente cae al guardar un aporte, se guarda y queda pendiente`: historial rechaza con `PriceSourceError` en el `POST …/movements` → 201, el movimiento está, `valuaciones` iguales a las de antes, `instrumento.pendiente === true`.
- `un aporte sin cantidad o con valor se rechaza`: → 400 `Falta la cantidad`; con `valor` → 400 `Datos del movimiento inválidos`.
- `una venta mayor a la tenencia se rechaza sin guardar`: retiro de 11 → 400 `Vendés más de lo que tenías a esa fecha` y el doc no cambió.
- `corregir o borrar un aporte que deja una venta sin tenencia se rechaza`: aporte 10, retiro 8. Corregir el aporte a 5 → 400 `OVERSOLD`. Borrarlo → 400 `OVERSOLD`. En los dos casos el doc sigue igual.
- `un movimiento anterior al alta se rechaza`: fecha `2026-09-30` → 400 `La fecha es anterior al alta de la inversión`.
- `el valor de una inversión con instrumento no se toca a mano`: `PATCH` con `valuacion` → 409 `El valor de esta inversión se calcula solo`; `DELETE …/valuations/2026-10-01` → 409 igual.
- `no deja cambiar el tipo ni pasar a una clase incompatible`: `tipo: "ahorro"` → 409 `INSTRUMENT_TYPE_LOCKED`; `clase: "bonos"` → 400 `CLASS_MISMATCH`.
- `corregir la cantidad inicial regenera`: `cantidadInicial: 20` → la última valuación vale `2400`.
- `una inversión sin instrumento no acepta cantidad`: movimiento con `cantidad` sobre `BINANCE` manual → 400.

- [ ] **Step 2: Run tests to verify they fail**

Run: `bunx vitest run server/src/http/routes/netWorthInstruments.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement the changes in `server/src/http/routes/netWorth.ts`**

Un helper local `regenerate(doc)` crea el contexto (`{ hoy: todayIso(), live: false }`) y llama a `regenerateInstrumentAsset(doc, context, { markPending: true })`, solo si `doc.instrumento` no es `null`.

- [ ] **Step 4: Run tests**

Run: `bunx vitest run server/src/http/routes && bun run typecheck`
Expected: PASS (incluye `netWorth.test.ts` sin cambios).

- [ ] **Step 5: Commit**

```bash
git add server/src/http/routes/netWorth.ts server/src/http/routes/netWorthInstruments.test.ts
git commit -m "feat(server): altas y movimientos de inversiones con instrumento"
```

### Task 6: Endpoints de instrumentos y precio

**Files:**
- Create: `server/src/http/routes/instruments.ts`
- Modify: `server/src/http/app.ts` (montar `app.use("/api/net-worth/instruments", instrumentsRouter)` antes de `/api/net-worth`)
- Test: `server/src/http/routes/instruments.test.ts`

**Interfaces:**
- Consumes: `createInstrumentOptionsCache`, `fetchInstrumentHistory`, `PriceSourceError` (Task 3); `closeOn`, `PRICE_MAX_AGE_DAYS` (Task 2); `createMepResolver`, `NO_MEP`.
- Produces:
  - `GET /api/net-worth/instruments?clase=bonos|acciones|cripto` → `InstrumentOptionDTO[]`. Clase inválida → 400 «Clase inválida». `PriceSourceError` → 503 «No se pudo consultar la fuente de precios».
  - `GET /api/net-worth/instruments/:fuente/:ticker/price?fecha=YYYY-MM-DD&moneda=ARS|USD` → `InstrumentPriceDTO`:
    - pide `fetchInstrumentHistory(fuente, ticker, fecha)` y usa `closeOn(historial, fecha)`;
    - convierte con el MEP de `fecha` si la moneda difiere de la nativa;
    - `unidad = INSTRUMENT_PRICE_UNIT[fuente]`, `fecha` = la del cierre.
  - Errores del precio:
    - parámetros inválidos o fecha futura → 400 «Consulta de precio inválida»;
    - sin cierre → 404 «Ese instrumento no tiene precios para esa fecha»;
    - fuente caída → 503 como arriba;
    - sin MEP → 503 `NO_MEP`.

- [ ] **Step 1: Write the failing tests**

- `lista los instrumentos de la clase`: mock de opciones → 200 con `[{ ticker: "GGAL", fuente: "acciones" }]`; `clase=otra` → 400.
- `devuelve el cierre de la fecha en la moneda pedida`: historial `AL30` `{2026-12-01: 75000}`, MEP `1500` en la serie `usd_mep` → `…/bonos/AL30/price?fecha=2026-12-02&moneda=USD` → `{ fecha: "2026-12-01", precio: 50, unidad: 100 }`.
- `un ticker sin historial responde 404`: historial `[]` → 404 con el mensaje.
- `la fuente caída responde 503`: historial rechaza `PriceSourceError` → 503.
- `una fecha futura o una moneda inválida responde 400`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `bunx vitest run server/src/http/routes/instruments.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `server/src/http/routes/instruments.ts` and mount it**

- [ ] **Step 4: Run tests**

Run: `bunx vitest run server/src/http && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/src/http/routes/instruments.ts server/src/http/routes/instruments.test.ts server/src/http/app.ts
git commit -m "feat(server): listado de instrumentos y precio de una fecha"
```

### Task 7: Avisos `precio_pendiente` y `valor_viejo` por precio

**Files:**
- Modify: `server/src/stats/investments.ts` (`alertsOf`)
- Test: `server/src/stats/investments.test.ts`

**Interfaces:**
- Consumes: `isInstrumentAsset` (Task 1).
- Produces: `VALOR_VIEJO_INSTRUMENTO_DIAS = 7`. Para un activo con instrumento:
  - `valor_viejo` si `daysBetween(ultimoPrecio?.fecha ?? hoy.fecha, hasta) > 7`, con `hoyFecha` igual a esa fecha;
  - `precio_pendiente` si `instrumento.pendiente`, con `hoyFecha = window.hoy.fecha`.
  - Las manuales no cambian.

- [ ] **Step 1: Write the failing tests**

- `una inversión con instrumento pendiente avisa precio_pendiente`: alerta `{ aviso: "precio_pendiente", activoId }` y `total.avisos` la incluye.
- `valor_viejo de un instrumento mira la fecha del precio con 7 días`: última valuación de hoy, pero `ultimoPrecio.fecha` de hace 8 días → `valor_viejo` con `hoyFecha` igual a la fecha del precio. Con 7 días no avisa. Una manual con valuación de hace 8 días no avisa.

- [ ] **Step 2: Run tests to verify they fail**

Run: `bunx vitest run server/src/stats/investments.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement in `alertsOf`**

- [ ] **Step 4: Run tests**

Run: `bunx vitest run server/src/stats server/src/http/routes/netWorth.test.ts && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/src/stats/investments.ts server/src/stats/investments.test.ts
git commit -m "feat(server): avisos de precio pendiente y precio viejo"
```

### Task 8: Cron, botón de actualizar y resumen

**Files:**
- Modify: `shared/src/dtos.ts` (`instrumentRefreshCountSchema = { updated, failed }` → `InstrumentRefreshCount`; `macroRefreshDtoSchema` + `inversiones: instrumentRefreshCountSchema`)
- Modify: `server/src/http/routes/cron.ts` (`/macro`)
- Modify: `server/src/import/refreshMacroData.ts`
- Modify: `client/src/macroRefreshSummary.ts`
- Test: `server/src/http/routes/cron.test.ts`, `server/src/http/routes/macro.test.ts`, `client/src/macroRefreshSummary.test.ts`

**Interfaces:**
- Consumes: `refreshInstrumentAssets` (Task 4). `InstrumentRefreshCount` se define en esta task; `refreshInstrumentAssets` (Task 4) devuelve `{ updated: number; failed: number }` con un tipo local que acá se reemplaza por el compartido.
- Produces:
  - `/api/cron/macro` responde `{ ...backfillMacro(), inversiones: await refreshInstrumentAssets({}, { hoy, live: false }) }`, con `hoy` sacado de `deps.now()`.
  - `refreshMacroData(userId)` suma `inversiones: await refreshInstrumentAssets({ userId }, { hoy, live: true })`.
  - El resumen suma «N inversión con precio» / «N inversiones con precio» si `updated > 0`, y «N inversión sin precio» / «N inversiones sin precio» si `failed > 0`.

- [ ] **Step 1: Write the failing tests**

- En `cron.test.ts`, mockear `../../import/refreshInstruments.js`: `corre todos los días… y devuelve lo que trajo` pasa a esperar `{ ...MACRO, inversiones: { updated: 1, failed: 0 } }` y `refreshInstrumentAssets` llamado con `({}, { hoy: <fecha de now>, live: false })`.
- En `macro.test.ts`: la respuesta de `POST /api/macro/refresh` incluye `inversiones` y llama con `{ userId: auth.userId }` y `live: true`.
- En `macroRefreshSummary.test.ts`: con `inversiones: { updated: 2, failed: 1 }` el texto incluye `2 inversiones con precio` y `1 inversión sin precio`. Con `{ updated: 0, failed: 0 }` no menciona inversiones.

- [ ] **Step 2: Run tests to verify they fail**

Run: `bunx vitest run server/src/http/routes/cron.test.ts server/src/http/routes/macro.test.ts client/src/macroRefreshSummary.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run tests**

Run: el mismo comando más `bun run typecheck`.
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/src/dtos.ts server/src/http/routes/cron.ts server/src/http/routes/cron.test.ts server/src/import/refreshMacroData.ts server/src/http/routes/macro.test.ts client/src/macroRefreshSummary.ts client/src/macroRefreshSummary.test.ts
git commit -m "feat(server): actualizar precios de inversiones en el cron y con el botón"
```

### Task 9: Dominio del cliente: instrumentos, cantidad y textos

**Files:**
- Create: `client/src/instruments.ts`
- Modify: `client/src/investments.ts` (`alertLabel`)
- Test: `client/src/instruments.test.ts`, `client/src/investments.test.ts`

**Interfaces:**
- Consumes: Task 1; `formatMoney`, `formatDayMonth`, `parseMoneyInput`.
- Produces (en `instruments.ts`):
  - `interface InstrumentPriceQuery { fuente: InstrumentSource; ticker: string; fecha: string; moneda: Currency }`
  - constantes: `NO_INSTRUMENT_LABEL`, `INSTRUMENT_LABEL`, `QUANTITY_LABEL`, `BOND_PAYMENTS_NOTE`, `PENDING_SAVE_NOTICE`, `AUTOMATIC_VALUE_HINT = "El valor de las inversiones con instrumento se calcula solo"`, con los textos de Global Constraints
  - `unitLabel(fuente: InstrumentSource, ticker: string): string`: `"nominales"`, `"acciones"`, `"CEDEARs"` o el ticker en cripto
  - `proposedQuantity(monto: number | null, quote: InstrumentPriceDTO | undefined, fuente: InstrumentSource): number | null`: `monto / (precio / unidad)` redondeado hacia abajo; entero salvo cripto (8 decimales); `null` si falta algo o da `≤ 0`
  - `formatQuantity(cantidad: number, fuente: InstrumentSource): string`: es-AR, 0 decimales u 8 en cripto
  - `quantityInput(editada: boolean, texto: string, propuesta: number | null, fuente: InstrumentSource): string`
  - `quantityValue(editada: boolean, texto: string, propuesta: number | null): number | null`: `parseMoneyInput(texto)` si `editada`, si no la propuesta; `null` si no es `> 0`
  - `quoteHint(quote: InstrumentPriceDTO, moneda: Currency): string`: `≈ <formatMoney(precio)> c/100 (cierre del dd/mm)` con unidad 100; `c/u` con unidad 1
  - `holdingLabel(asset: InstrumentAsset, hoy: string): string`: `<formatQuantity(holdingOn(asset, hoy))> <ticker>`, más ` · <formatMoney(precio)>[ c/100] al dd/mm` si hay `ultimoPrecio`
  - `holdingHint(asset: InstrumentAsset, fecha: string): string`: `Tenías <cantidad> <unitLabel>`
  - `manualValueAssets(assets: ManualAssetDTO[]): ManualAssetDTO[]`
  - `showsBondPaymentsNote(clase: InvestmentClass | null, assets: ManualAssetDTO[]): boolean`
- Produces (en `investments.ts`): `alertLabel` con `precio_pendiente` → `<prefijo>falta actualizar el precio; el último cambio todavía no está en el valor`. Sin nombre, con la primera letra en mayúscula.

- [ ] **Step 1: Write the failing tests**

- `proposedQuantity redondea hacia abajo según la fuente`: `(1000, { precio: 50.19, unidad: 100 }, "bonos")` → `1992`. `(500000, { precio: 4625, unidad: 1 }, "acciones")` → `108`. `(100, { precio: 49610, unidad: 1 }, "cripto")` → `0.00201572`. Sin quote o con monto `null` → `null`.
- `la cantidad editada pisa la propuesta`: `quantityValue(true, "0,5", 3) === 0.5`, `quantityValue(false, "", 3) === 3`, `quantityValue(true, "", 3) === null`.
- `quoteHint muestra unidad y fecha del cierre`: `{ fecha: "2026-12-03", precio: 50.19, unidad: 100 }`, USD → `` `≈ ${formatMoney(50.19, "USD")} c/100 (cierre del 03/12)` ``; unidad 1, ARS → `c/u`.
- `holdingLabel muestra tenencia y último precio`: GGAL con 108 y `ultimoPrecio { fecha: "2026-12-03", precio: 4625 }` → `` `108 GGAL · ${formatMoney(4625, "ARS")} al 03/12` ``.
- `unitLabel por fuente` y `holdingHint`: `"Tenías 108 acciones"`.
- `manualValueAssets saca las de instrumento` y `showsBondPaymentsNote solo con un bono con instrumento`.
- En `investments.test.ts`: `alertLabel` de `precio_pendiente` con nombre `"GGAL"` → `"GGAL: falta actualizar el precio; el último cambio todavía no está en el valor"`; sin nombre → empieza con `"Falta actualizar"`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `bunx vitest run client/src/instruments.test.ts client/src/investments.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run tests**

Run: el mismo comando más `bun run typecheck`.
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add client/src/instruments.ts client/src/instruments.test.ts client/src/investments.ts client/src/investments.test.ts
git commit -m "feat(client): cantidad propuesta y textos de inversiones con instrumento"
```

### Task 10: Borradores y pedidos de alta y movimientos

**Files:**
- Modify: `client/src/netWorth.ts` (`AssetDraft`, `assetDraftFrom`, `assetRequest` y helpers)
- Modify: `client/src/investmentForms.ts` (`MovementDraft`, pedidos, filas, opciones)
- Test: `client/src/netWorth.test.ts`, `client/src/investmentForms.test.ts`

**Interfaces:**
- Consumes: Task 9.
- Produces en `netWorth.ts`:
  - `AssetDraft` suma `instrumento: InstrumentOptionDTO | null`, `cantidad: string`, `cantidadEditada: boolean` y `cantidadInicial: string` (solo al editar).
  - `draftWithInstrument(draft: AssetDraft, instrumento: InstrumentOptionDTO | null): AssetDraft`: si `nombre` está vacío o es el ticker anterior, pasa a ser el ticker. Resetea `cantidad` y `cantidadEditada`.
  - `draftWithClase(draft: AssetDraft, clase: InvestmentClass): AssetDraft`: saca el instrumento si su fuente no es de la clase.
  - `draftWithQuantityReset(draft: AssetDraft, patch: Partial<Pick<AssetDraft, "fecha" | "moneda" | "origen">>): AssetDraft`: aplica el cambio y pone `cantidadEditada: false`. `draftWithOrigin` lo usa.
  - `editQuantity(draft: AssetDraft, texto: string): AssetDraft`: `cantidad = texto`, `cantidadEditada: true`.
  - `assetPriceQuery(draft: AssetDraft, today: string): InstrumentPriceQuery | null`: solo para un alta con instrumento y fecha válida.
  - `assetRequest(draft: AssetDraft, asset: ManualAssetDTO | null, today: string, propuesta: number | null): AssetRequest | null`:
    - en un alta con instrumento, el body suma `instrumento: { ticker, fuente, cantidad: quantityValue(…) }` y da `null` si no hay cantidad;
    - al editar un activo con instrumento, el body solo puede llevar `nombre` y `cantidadInicial`, nunca `valuacion`, `tipo` ni `clase`.
- Produces en `investmentForms.ts`:
  - `MovementDraft` suma `cantidad: string` y `cantidadEditada: boolean`.
  - `movementDraftWithQuantityReset(draft: MovementDraft, patch: Partial<Pick<MovementDraft, "fecha" | "assetId">>): MovementDraft` (aplica y pone `cantidadEditada: false`) y `editMovementQuantity(draft: MovementDraft, texto: string): MovementDraft`.
  - `movementPriceQuery(draft: MovementDraft, assets: ManualAssetDTO[], today: string): InstrumentPriceQuery | null`.
  - `movementRequest(draft: MovementDraft, today: string, assets: ManualAssetDTO[], propuesta: number | null): MovementRequest | null` y `movementUpdateRequest(draft, today, movementId, assets, propuesta)`:
    - con instrumento, el body lleva `cantidad` y nunca `valor`; sin cantidad, `null`;
    - sin instrumento, como hoy.
  - `movementCorrectionDraft` copia `cantidad` (formateada) con `cantidadEditada: true`.
  - `movementRows` suma ` · <formatQuantity> <ticker>` al `label` si el movimiento tiene cantidad.
  - `valueOptions(assets: ManualAssetDTO[]): InvestmentOption[]` = `investmentOptions(manualValueAssets(assets))`.

- [ ] **Step 1: Write the failing tests**

- `elegir un instrumento pone el ticker como nombre sin pisar uno propio`: nombre vacío → `"GGAL"`; nombre `"Mi cartera"` → queda; nombre `"GGAL"` y cambio a `AAPL` → `"AAPL"`.
- `cambiar fecha o moneda vuelve a la cantidad propuesta; cambiar el monto no`: tras `editQuantity`, `draftWithQuantityReset(…, { fecha })` → `cantidadEditada: false`; un cambio de monto con el setter común la deja en `true`.
- `el alta con instrumento manda la cantidad`: origen `"ahora"`, propuesta `108` → body con `aporteInicial: true` e `instrumento: { ticker: "GGAL", fuente: "acciones", cantidad: 108 }`. Sin propuesta ni cantidad editada → `null`.
- `editar un activo con instrumento no manda valuación`: cambiar nombre y `cantidadInicial` → body `{ nombre, cantidadInicial }`.
- `cambiar la fecha de un aporte vuelve a la cantidad propuesta`: tras `editMovementQuantity`, `movementDraftWithQuantityReset(…, { fecha })` → `cantidadEditada: false`.
- `un aporte con instrumento manda cantidad y no valor`: propuesta `5` → body `{ fecha, tipo, monto, cantidad: 5 }`; con `valor` escrito, igual sin `valor`.
- `la fila de un movimiento con cantidad la muestra`: label termina en `· 5 GGAL`.
- `valueOptions saca las inversiones con instrumento`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `bunx vitest run client/src/netWorth.test.ts client/src/investmentForms.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run tests**

Run: `bunx vitest run client/src && bun run typecheck`
Expected: PASS. Los hooks que llaman a las funciones con la firma vieja se adaptan con `propuesta: null` hasta las Tasks 11 y 12.

- [ ] **Step 5: Commit**

```bash
git add client/src/netWorth.ts client/src/netWorth.test.ts client/src/investmentForms.ts client/src/investmentForms.test.ts <hooks adaptados>
git commit -m "feat(client): borradores con instrumento y cantidad"
```

### Task 11: Agregar inversión con instrumento

**Files:**
- Modify: `client/src/api/hooks.ts` (`useInstrumentOptions`, `useInstrumentPrice`)
- Modify: `client/src/components/useManualAssetForm.ts`
- Modify: `client/src/components/useManualAssetEditor.ts` (`onSaved?: (asset: ManualAssetDTO) => void`)
- Modify: `client/src/components/ManualAssetEditor.tsx`
- Create: `client/src/components/InstrumentField.tsx`, `client/src/components/QuantityField.tsx`
- Test: `client/src/components/ManualAssetEditor.test.tsx` (existente o nuevo; `fetch` mockeado como en los tests de páginas)

**Interfaces:**
- Consumes: Tasks 9 y 10; endpoints de la Task 6.
- Produces:
  - `useInstrumentOptions(clase: InvestmentClass | null)`: `useQuery` con clave `["instrument-options", clase]`, `enabled: clase !== null` y `staleTime` de 10 minutos.
  - `useInstrumentPrice(query: InstrumentPriceQuery | null)`: clave `["instrument-price", fuente, ticker, fecha, moneda]`, `enabled: query !== null` y `retry: false`.
  - `interface InstrumentFieldProps { options: InstrumentOptionDTO[]; value: InstrumentOptionDTO | null; loading: boolean; disabled?: boolean; onChange: (value: InstrumentOptionDTO | null) => void }`: un MUI `Autocomplete` con etiqueta «Instrumento». `null` se muestra como «Sin instrumento (valor a mano)».
  - `interface QuantityFieldProps { value: string; unit: string; hint: string; error: string | null; onChange: (texto: string) => void }`: `TextField` «Cantidad» con la unidad como adorno final, `inputMode: "decimal"`, y como `helperText` el `error` o el `hint`.
  - `useManualAssetForm` suma `instrumentOptions`, `optionsLoading`, `quote`, `quoteError`, `propuesta`, `quantityText`, `setInstrumento`, `setCantidad`. `setFecha`, `setMoneda` y `setOrigen` usan `draftWithQuantityReset`; `setClase` usa `draftWithClase`.

Comportamiento del editor:
- En un alta de tipo `inversion` con clase, `InstrumentField` va debajo de «Clase».
- Con instrumento elegido, `QuantityField` va debajo del monto. `hint` es `quoteHint`; el error es el mensaje del 404 o del 503.
- Al editar un activo con instrumento:
  - el instrumento se muestra deshabilitado;
  - no hay campos de monto ni fecha;
  - si `cantidadInicial > 0`, aparece «Cantidad inicial»;
  - el historial de valuaciones va sin botones de borrar.
- Al guardar, llama a `onSaved(asset)` con el DTO devuelto.

- [ ] **Step 1: Write the failing tests**

- `al elegir un instrumento propone la cantidad con el precio del día`: clase Acciones, instrumento `GGAL`, monto `500.000`, precio mockeado `{ fecha: "2026-12-03", precio: 4625, unidad: 1 }` → el campo «Cantidad» muestra `108` y el texto `cierre del 03/12`. Guardar manda `instrumento.cantidad: 108`.
- `si edito la cantidad no se recalcula al cambiar el monto`: escribir `100` en «Cantidad» y cambiar el monto → sigue `100`.
- `un instrumento sin historial avisa y no deja guardar con instrumento`: precio 404 → se ve «Ese instrumento no tiene precios para esa fecha» y «Guardar» está deshabilitado.
- `editar una inversión con instrumento no muestra monto ni borrar valores`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `bunx vitest run client/src/components/ManualAssetEditor.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run tests**

Run: `bunx vitest run client/src && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add client/src/api/hooks.ts client/src/components/useManualAssetForm.ts client/src/components/useManualAssetEditor.ts client/src/components/ManualAssetEditor.tsx client/src/components/InstrumentField.tsx client/src/components/QuantityField.tsx client/src/components/ManualAssetEditor.test.tsx
git commit -m "feat(client): agregar una inversión con instrumento y cantidad propuesta"
```

### Task 12: Aportes, valores y página

**Files:**
- Modify: `client/src/components/useInvestmentMovementForm.ts`, `client/src/components/useInvestmentMovementSheet.ts` (`onSaved: (asset: ManualAssetDTO) => void`), `client/src/components/InvestmentMovementSheet.tsx`
- Modify: `client/src/components/useInvestmentValueForm.ts` (usar `valueOptions`)
- Create: `client/src/components/usePendingPriceNotice.ts`
- Modify: `client/src/pages/useInvestmentsPage.ts`, `client/src/pages/InvestmentsPage.tsx`
- Modify: `client/src/components/InvestmentClassSection.tsx`
- Test: `client/src/components/InvestmentMovementSheet.test.tsx`, `client/src/components/InvestmentValueSheet.test.tsx`, `client/src/pages/InvestmentsPage.test.tsx`, `client/src/components/InvestmentClassSection.test.tsx`

**Interfaces:**
- Consumes: Tasks 9–11.
- Produces:
  - `usePendingPriceNotice(): { open: boolean; notify: (asset: ManualAssetDTO) => void; close: () => void }`: abre si `asset.instrumento?.pendiente`.
  - En la hoja de aportes, con una inversión con instrumento elegida:
    - `QuantityField` reemplaza «Valor de la inversión después del aporte»;
    - en un retiro, el `hint` suma `holdingHint` de la fecha.
  - `InvestmentsPageState` suma `canRecordValue: boolean` (hay alguna inversión sin instrumento) y la noticia de precio pendiente.
  - El encabezado deshabilita «Anotar valor» si `!canRecordValue` y muestra `AUTOMATIC_VALUE_HINT` como `caption`. Un MUI `Snackbar` muestra `PENDING_SAVE_NOTICE` cuando la noticia está abierta.
  - `InvestmentClassSection`:
    - debajo del nombre de cada inversión con instrumento, `holdingLabel` en `caption`;
    - en la fila de Bonos, `BOND_PAYMENTS_NOTE` si `showsBondPaymentsNote`;
    - el chip de un aviso de una inversión con instrumento llama a `onEditAsset` en vez de `onAddValue`.

- [ ] **Step 1: Write the failing tests**

- `un aporte a una inversión con instrumento pide cantidad y no valor`: se ve «Cantidad» con la propuesta y no «Valor de la inversión después del aporte»; guardar manda `cantidad`.
- `un retiro muestra la tenencia a esa fecha`: texto `Tenías 15 acciones`.
- `si el aporte vuelve pendiente, la página avisa`: respuesta del `POST` con `instrumento.pendiente: true` → se ve «Se guardó; el precio se actualiza cuando la fuente responda».
- `Anotar valor no lista inversiones con instrumento y se deshabilita si son todas`: con una sola inversión con instrumento → botón deshabilitado y texto «El valor de las inversiones con instrumento se calcula solo».
- `la tabla muestra tenencia y precio, y la nota de bonos`: `108 GGAL · … al 03/12`; con un bono con instrumento, la nota de pagos.
- `el chip de un aviso de instrumento abre el editor`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `bunx vitest run client/src/components/InvestmentMovementSheet.test.tsx client/src/components/InvestmentValueSheet.test.tsx client/src/pages/InvestmentsPage.test.tsx client/src/components/InvestmentClassSection.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run tests**

Run: `bunx vitest run client/src && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add client/src/components/useInvestmentMovementForm.ts client/src/components/useInvestmentMovementSheet.ts client/src/components/InvestmentMovementSheet.tsx client/src/components/InvestmentMovementSheet.test.tsx client/src/components/useInvestmentValueForm.ts client/src/components/InvestmentValueSheet.test.tsx client/src/components/usePendingPriceNotice.ts client/src/pages/useInvestmentsPage.ts client/src/pages/InvestmentsPage.tsx client/src/pages/InvestmentsPage.test.tsx client/src/components/InvestmentClassSection.tsx client/src/components/InvestmentClassSection.test.tsx
git commit -m "feat(client): aportes con cantidad, valor automático y tenencia en la tabla"
```

### Task 13: Verificación completa en el navegador

**Files:** ninguno del repo. El script de preview queda en `.superpowers/preview/`, ignorado por git.

- [ ] **Step 1: Suite completa y typecheck**

Run: `bunx vitest run && bun run typecheck`
Expected: todo en verde.

- [ ] **Step 2: Levantar el preview con datos sintéticos**

Copiar el armado de `../trading/.superpowers/preview/run`: Mongo en memoria con datos inventados en `127.0.0.1:4000`, Vite en `[::1]:5173` y cookie de prueba firmada. No usar Atlas ni el puerto 4100. Los precios salen en vivo de data912 y Binance (datos públicos).

- [ ] **Step 3: Recorrer el flujo en Chrome**

- Agregar una acción `GGAL` en pesos con «La pongo ahora»: aparece la cantidad propuesta y la tabla muestra tenencia y precio.
- Agregar `BTC` en dólares y `AL30` en dólares: el valor está convertido (no ×1.500).
- Anotar un aporte y un retiro con cantidad propuesta; una venta mayor a la tenencia muestra «Vendés más de lo que tenías a esa fecha».
- «Anotar valor» está deshabilitado si todas tienen instrumento.
- Botón de actualizar datos: el resumen menciona las inversiones con precio.
- Revisar en ancho de celular.

Sacar capturas del alta, la tabla y la hoja de aportes para el PR.

- [ ] **Step 4: Push**

```bash
git push
```
