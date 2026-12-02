# Corregir un aporte o retiro desde «Anotar aporte» — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que «Anotar aporte» liste los aportes y retiros de la inversión elegida y permita corregir (lápiz, con un PATCH nuevo) o borrar (tachito) cada uno.

**Architecture:** el server suma `PATCH /net-worth/assets/:id/movements/:movementId`. En el cliente se repite el patrón de «Anotar valor»: funciones puras en `investmentForms.ts`, el modo corrección en `useInvestmentMovementForm`, los pedidos y los errores en un hook de la hoja (`useInvestmentMovementSheet`, como `useInvestmentValueSheet`), el borrado con confirmación en `useMovementDeletion` (como `useValuationDeletion`), y la hoja solo dibuja.

**Tech Stack:** Express + Mongoose + zod (`shared`), React 18 + MUI, TanStack Query, Vitest + Testing Library + supertest, Bun.

**Spec:** `docs/superpowers/specs/2026-12-01-corregir-aporte-inversion-design.md`

## Global Constraints

- Sin comentarios en el código; componentes con props destructuradas en la firma e interfaces; sin `any`.
- Lógica de negocio en funciones puras con su spec; la hoja no declara reglas.
- Textos exactos: «Aportes y retiros», «Corregir aporte del <fecha>» / «Corregir retiro del <fecha>», «Cancelar», «Borrar movimiento» (título de la confirmación), «Borrar» (botón), «¿Borrar el aporte del <fecha> (<monto>)?» / «¿Borrar el retiro del…?».
- Filas: `<fecha> · Aporte|Retiro · <formatMoney>`; `aria-label` `corregir aporte del <fecha>` / `borrar retiro del <fecha>`.
- Mensajes del server: los existentes (`INVALID_MOVEMENT`, `FUTURE_MOVEMENT`, `MOVEMENT_NOT_FOUND`); 404 de `findAsset` para activos ajenos o inexistentes.
- Corrigiendo: fecha y tipo editables, «Valor de la inversión después del aporte» oculto, foco en el monto.
- Tests: server `bunx vitest run server/src/http/routes/netWorth.test.ts server/src/http/isolation.test.ts`; cliente con `bunx vitest run <archivo>`; `bun run typecheck`.

## Review Focus

- PATCH con el id de un movimiento de otra inversión del mismo usuario: 404, no edita nada. Test en Task 1.
- Cambiar el tipo de aporte a retiro al corregir: se manda el tipo nuevo. Test en Task 3.
- Borrar el movimiento que se corrige: vuelve a «nuevo» solo si el borrado sale bien. Test en Task 3.
- Errores: el del último intento, y se limpia al elegir otra inversión. Test en Task 3.
- Doble borrado: tachitos deshabilitados mientras hay uno en curso. Test en Task 3.

---

### Task 1: Endpoint para corregir un movimiento

**Files:**
- Modify: `shared/src/dtos.ts` (junto a `investmentMovementCreateSchema`)
- Modify: `server/src/http/routes/netWorth.ts`
- Test: `server/src/http/routes/netWorth.test.ts`, `server/src/http/isolation.test.ts`

**Interfaces:**
- Produces: `investmentMovementUpdateSchema = z.object({ fecha: isoDateSchema, tipo: investmentMovementTypeSchema, monto: z.number().positive() }).strict()` y `type InvestmentMovementUpdateDTO`. Ruta `PATCH /net-worth/assets/:id/movements/:movementId` → 200 con el `ManualAssetDTO`.

- [ ] **Step 1: Tests que fallan** (en `describe("inversiones: clase y movimientos")`, con la fecha fija 2026-10-03 del archivo)
  - `"corrige un movimiento y conserva su id"`: `createdBinance({ aporteInicial: true })`, PATCH `{ fecha: "2026-10-02", tipo: "retiro", monto: 300 }` → 200 y `movimientos` `[{ id: <mismo id>, fecha: "2026-10-02", tipo: "retiro", monto: 300 }]`; `valuaciones` sin cambios.
  - `it.each` de 400: monto 0 → «Datos del movimiento inválidos»; campo de más (`valor: 1`) → «Datos del movimiento inválidos»; fecha 2026-10-04 → «La fecha del movimiento no puede ser futura».
  - `"con un movimiento de otra inversión o inexistente responde 404"`: el id de un movimiento de otro Binance del mismo usuario → 404 «Movimiento no encontrado» y ese otro movimiento sigue igual; `MISSING_ID` → 404; activo `MISSING_ID` → 404.
  - En `isolation.test.ts`, en «presupuestos, servicios, activos y reglas son de cada uno»: `beto` PATCH `/api/net-worth/assets/${asset.id}/movements/${asset.id}` con un cuerpo válido → 404.
- [ ] **Step 2: Correrlos y ver que fallan** — Run: `bunx vitest run server/src/http/routes/netWorth.test.ts server/src/http/isolation.test.ts` — Expected: FAIL (la ruta no existe: 404 en el caso feliz, 404 en vez de 400).
- [ ] **Step 3: Schema en `shared` y ruta en `netWorth.ts`** — orden: validar cuerpo → fecha futura → `findAsset` → buscar el movimiento por id (404) → `set` de fecha, tipo y monto → `save` → `toManualAssetDTO`.
- [ ] **Step 4: Correr los tests y ver que pasan** — mismo comando — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(server): corregir un aporte o retiro de una inversión`

### Task 2: Dominio y hook de API del cliente

**Files:**
- Modify: `client/src/investmentForms.ts`, `client/src/api/hooks.ts`
- Test: `client/src/investmentForms.test.ts`

**Interfaces:**
- Consumes: `InvestmentMovementUpdateDTO` (Task 1).
- Produces:
  - `movementRows(assets: ManualAssetDTO[], assetId: string): InvestmentMovementDTO[]` — del más nuevo al más viejo (`movementsNewestFirst`), `[]` sin inversión.
  - `interface MovementForm { draft: MovementDraft; corrigiendo: InvestmentMovementDTO | null }`.
  - `movementCorrectionDraft(assetId: string, movimiento: InvestmentMovementDTO): MovementDraft` — `monto` con `formatMoneyInput`, `valor: ""`.
  - `movementCorrectionTitle({ fecha, tipo }): string` → `Corregir aporte del ${fecha}`.
  - `deleteMovementMessage(movimiento, moneda: Currency): string` → `¿Borrar el aporte del ${fecha} (${formatMoney(monto, moneda)})?`.
  - `interface MovementUpdateRequest { id: string; movementId: string; body: InvestmentMovementUpdateDTO }` y `movementUpdateRequest(draft: MovementDraft, today: string, movementId: string): MovementUpdateRequest | null` (mismas validaciones que `movementRequest`, sin `valor`).
  - `movementFormAfterDeletion(form: MovementForm, assets: ManualAssetDTO[], today: string, borrado: InvestmentMovementDTO): MovementForm` — si se corregía `borrado.id`, `{ draft: movementDraftFrom(assets, today, form.draft.assetId), corrigiendo: null }`; si no, `form` tal cual.
  - `useUpdateInvestmentMovement()` — `PATCH /net-worth/assets/${id}/movements/${movementId}`, `onSuccess: invalidateAssets`.

- [ ] **Step 1: Tests que fallan** — `movementRows` (BONOS con m1 y un retiro m2 2026-11-10 → `[m2, m1]`; `""` → `[]`); `movementCorrectionDraft` (m1 → `{ assetId: "a-bonos", tipo: "aporte", fecha: "2026-06-10", monto: "500.000", valor: "" }`); títulos y mensaje (`shown(...)` → `¿Borrar el retiro del 2026-11-10 ($ 200.000,00)?`); `movementUpdateRequest` (válido → body sin `valor`; monto vacío o fecha futura → `null`); `movementFormAfterDeletion` (corrigiendo el borrado → nuevo con fecha hoy y monto vacío; otro → mismo objeto `toBe`).
- [ ] **Step 2: Ver que fallan** — Run: `bunx vitest run client/src/investmentForms.test.ts` — Expected: FAIL, funciones no exportadas.
- [ ] **Step 3: Implementar las funciones y el hook de API.**
- [ ] **Step 4: Ver que pasan** — mismo comando + `bun run typecheck` — Expected: PASS, sin errores de tipos.
- [ ] **Step 5: Commit** — `feat(client): dominio para corregir aportes y retiros`

### Task 3: Lista, corrección y borrado en «Anotar aporte»

**Files:**
- Modify: `client/src/components/useInvestmentMovementForm.ts`, `client/src/components/InvestmentMovementSheet.tsx`
- Create: `client/src/components/useMovementDeletion.ts`, `client/src/components/useInvestmentMovementSheet.ts`
- Test: `client/src/components/InvestmentMovementSheet.test.tsx`

**Interfaces:**
- Consumes: todo lo de Task 2.
- Produces:
  - `useInvestmentMovementForm` suma `movimientos: InvestmentMovementDTO[]`, `corrigiendo: InvestmentMovementDTO | null`, `startCorrection(movementId)`, `cancelCorrection()`, `forgetMovement(borrado)`; el estado pasa a un `MovementForm`.
  - `useMovementDeletion(assetId, rows, onDeleted)` → `{ pending, deleting, error, askDelete(movementId), cancelDelete, confirmDelete, reset }`, con `onDeleted` en el `onSuccess` del mutate.
  - `useInvestmentMovementSheet(assets, today, assetId, onSaved)` → lo que la hoja necesita; `save` manda POST (nuevo) o PATCH (corrigiendo); cada acción arranca limpiando los errores de alta, corrección y borrado.

- [ ] **Step 1: Tests que fallan** (fixture local `CON_RETIRO = { ...BONOS, movimientos: [m1, { id: "m2", fecha: "2026-11-10", tipo: "retiro", monto: 200000 }] }`)
  - `"lista los aportes y retiros del más nuevo al más viejo"` — filas `2026-11-10 · Retiro · $ 200.000,00`, `2026-06-10 · Aporte · $ 500.000,00`.
  - `"sin inversión elegida no muestra la lista"`.
  - `"corrige un aporte: cambia tipo y monto y manda el PATCH"` — título «Corregir aporte del 2026-06-10», fecha `2026-06-10` habilitada, monto `500.000` con foco, sin el campo de valor después; Retiro + `600.000` → PATCH `/api/net-worth/assets/a-bonos/movements/m1` con `{ fecha: "2026-06-10", tipo: "retiro", monto: 600000 }`; `onClose` llamado.
  - `"cancelar vuelve a anotar uno nuevo"` — sin título, fecha hoy, monto vacío, campo de valor visible.
  - `"elegir otra inversión sale de la corrección"`.
  - `"borra un movimiento después de confirmar y la hoja sigue abierta"` — diálogo «Borrar movimiento» con `¿Borrar el aporte del 2026-06-10 ($ 500.000,00)?`; DELETE `/api/net-worth/assets/a-bonos/movements/m1`; `onClose` no llamado.
  - `"cancelar la confirmación no borra nada"`.
  - `"borrar el que se corrige vuelve a anotar uno nuevo"`.
  - `"si el borrado falla sigue la corrección"` — error en la hoja y título sigue.
  - `"el error de un borrado se va al elegir otra inversión"`.
  - `"muestra el error del último intento y no el de uno anterior"` — POST falla, DELETE falla → solo el del DELETE.
  - `"mientras se borra un movimiento no se puede borrar otro"`.
- [ ] **Step 2: Ver que fallan** — Run: `bunx vitest run client/src/components/InvestmentMovementSheet.test.tsx` — Expected: FAIL, no existe la lista «aportes y retiros».
- [ ] **Step 3: Hooks** (`useInvestmentMovementForm`, `useMovementDeletion`, `useInvestmentMovementSheet`).
- [ ] **Step 4: Hoja** — `MovementList` (como `ValuationList`, `pr: 11`, sin `edge`), título y «Cancelar» corrigiendo, campo de valor solo en «nuevo», `inputRef` en el monto, `ConfirmDialog`.
- [ ] **Step 5: Ver que pasan** — Run: `bunx vitest run client/src/components/InvestmentMovementSheet.test.tsx client/src/investmentForms.test.ts client/src/pages/InvestmentsPage.test.tsx` — Expected: PASS.
- [ ] **Step 6: Suite completa y typecheck** — Run: `bun run typecheck && bunx vitest run` — Expected: todo en verde.
- [ ] **Step 7: Commit** — `feat(client): corregir y borrar aportes desde la hoja de aportes`
