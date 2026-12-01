# Captura del cupón por mail — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que la búsqueda de mails de iCloud importe las capturas del cupón del crédito que te mandás a vos mismo.

**Architecture:** `MailMessage` suma `imageParts` al lado de `pdfParts`. El cliente de iCloud las junta solo en mails cuyo remitente es una dirección propia. `syncMail` manda cada imagen a `importCouponImage` y cada PDF a `importPdf`, con el mismo registro por adjunto.

**Tech Stack:** TypeScript, Express, Mongoose, imapflow, Vitest (+ mongodb-memory-server con `withDb`).

**Spec:** `docs/superpowers/specs/2026-12-01-cupon-captura-por-mail-design.md`

## Global Constraints

- Formatos de imagen: `image/png`, `image/jpeg`, `image/heic` o nombre que termine en `.png`, `.jpg`, `.jpeg`, `.heic` (sin distinguir mayúsculas), los mismos que `POST /api/import`.
- Remitentes propios: `ICLOUD_USER` y `OWNER_EMAIL`, normalizados con `normalizeEmail` (`server/src/auth/authConfig.ts`).
- Tope por adjunto: `MAX_PDF_BYTES` (15 MB), también para imágenes.
- Sin comentarios en el código. Fixtures sintéticos: nada de montos, direcciones ni nombres reales.
- Tests desde el worktree: `bunx vitest run <ruta>`.

## Review Focus

- Un mail propio con una imagen que no es un cupón (una foto): queda omitido con «No se reconoció la captura del cupón», no fallido, y no se relee. → Task 2.
- Google Vision caído: la captura queda fallida y la próxima corrida la reintenta. → Task 2.
- Un newsletter o un mail de otro con imágenes: no aparece en la lista ni se baja nada. → Task 3.
- La dirección propia con otras mayúsculas o espacios (`Usuario@iCloud.com `): igual cuenta como propia. → Tasks 3 y 4.
- Sin `OWNER_EMAIL` en el entorno: la lista de propias queda solo con `ICLOUD_USER`, sin entradas vacías. → Task 4.

---

### Task 1: Formatos de imagen compartidos

**Files:**
- Create: `server/src/import/imageFiles.ts`
- Test: `server/src/import/imageFiles.test.ts`
- Modify: `server/src/http/routes/import.ts:10-18` (usa el módulo nuevo; borra `IMAGE_TYPES`, `IMAGE_EXTENSION` e `isImage` locales)

**Interfaces:**
- Produces: `isImageFile({ mimeType, fileName }: { mimeType: string; fileName: string }): boolean`

- [ ] **Step 1: Test que falla** (`imageFiles.test.ts`)

```ts
it("acepta PNG, JPG y HEIC por tipo o por nombre", () => {
  expect(isImageFile({ mimeType: "image/png", fileName: "" })).toBe(true);
  expect(isImageFile({ mimeType: "image/jpeg", fileName: "x" })).toBe(true);
  expect(isImageFile({ mimeType: "application/octet-stream", fileName: "IMG_0001.HEIC" })).toBe(true);
  expect(isImageFile({ mimeType: "application/octet-stream", fileName: "captura.JPG" })).toBe(true);
});
it("rechaza PDFs, GIFs y otros tipos", () => {
  expect(isImageFile({ mimeType: "application/pdf", fileName: "cupon.pdf" })).toBe(false);
  expect(isImageFile({ mimeType: "image/gif", fileName: "logo.gif" })).toBe(false);
  expect(isImageFile({ mimeType: "text/html", fileName: "" })).toBe(false);
});
```

- [ ] **Step 2:** `bunx vitest run server/src/import/imageFiles.test.ts` → FAIL (no existe el módulo).
- [ ] **Step 3:** implementar `isImageFile` (tipo en minúsculas contra el set, nombre contra `/\.(png|jpe?g|heic)$/i`) y que `import.ts` lo use con `{ mimeType: file.mimetype, fileName: file.originalname }`.
- [ ] **Step 4:** `bunx vitest run server/src/import/imageFiles.test.ts server/src/http/routes/import.test.ts` → PASS.
- [ ] **Step 5:** commit `refactor(server): los formatos de imagen de Importar en un módulo propio`.

### Task 2: `syncMail` importa las imágenes

**Files:**
- Modify: `server/src/mail/mailClient.ts` (`MailMessage` suma `imageParts: P[]`)
- Modify: `server/src/gmail/gmailSource.ts` (`getMessage` devuelve `imageParts: []`)
- Modify: `server/src/testing/mailFixtures.ts` (`FakeMailMessage.imageParts?: P[]`, `getMessage` devuelve `imageParts ?? []`)
- Modify: `server/src/mail/syncMail.ts`
- Test: `server/src/mail/syncMail.test.ts`

**Interfaces:**
- Consumes: `importCouponImage(input: ImportPdfInput): Promise<ImportPdfOutcome>` (`server/src/import/importCouponImage.ts`).
- Produces: `MailMessage<P>.imageParts: P[]`; `SyncMailDeps.importImage?: (input: ImportPdfInput) => Promise<ImportPdfOutcome>` (por defecto `importCouponImage`).

- [ ] **Step 1: Tests que fallan** (`syncMail.test.ts`, con `fakeMailClient` y un `importImage` falso por nombre igual que `importByName`)
  - `classifyImportError`: `"una captura reconocida que no cierra guarda el tipo cupón"`: `CouponImageTotalsError`, `CouponImageMismatchError` y `MissingPreviousCouponError` dan `{ outcome: "skipped", kind: "coupon" }`; `UnrecognizedCouponImageError` da `kind: null`.
  - `classifyImportError`: `"un OCR que no anduvo es fallido para reintentarlo"`: `OcrFailedError` y `OcrUnavailableError` dan `{ outcome: "failed", detail: <su mensaje>, kind: null }`.
  - `syncMail`: `"una captura se importa con el importador de imágenes y un PDF con el de PDF"`: un mail con `pdfParts: [pdfPart("1", "resumen.pdf")]` e `imageParts: [pdfPart("2", "captura.png")]`. `importPdf` recibe solo `resumen.pdf`, `importImage` solo `captura.png` con `data = fakePdfBytes(id, "2")`, y los dos ítems quedan importados.
  - `syncMail`: `"una imagen que no es un cupón queda omitida con el motivo y no se relee"`: `importImage` tira `UnrecognizedCouponImageError`. Ítem `{ outcome: "skipped", detail: "No se reconoció la captura del cupón", kind: null }`. En una segunda corrida `getMessage` no se llama.
  - `syncMail`: `"si el OCR falla la captura queda fallida y la próxima corrida la importa"`: primera corrida `OcrFailedError` → `failed`; segunda corrida con `importImage` que devuelve un outcome de cupón → `imported`.
  - `syncMail`: `"una captura de más de 15 MB queda omitida sin bajarla"`: `pdfPart("2", "grande.png", MAX_PDF_BYTES + 1)` en `imageParts` → `skipped`, `downloadPart` no se llama.
- [ ] **Step 2:** `bunx vitest run server/src/mail/syncMail.test.ts` → FAIL.
- [ ] **Step 3:** implementar. `processMessage` recorre `pdfParts` con `ctx.importPdf` y después `imageParts` con `ctx.importImage`. «Sin adjuntos» pasa a ser `pdfParts` e `imageParts` vacíos, con el mismo registro `NO_PDF_PART_ID`. `classifyImportError` chequea los errores de OCR antes de `IngestionError`. `recognizedKindOf` suma los tres errores de captura reconocida.
- [ ] **Step 4:** `bunx vitest run server/src/mail server/src/gmail` → PASS.
- [ ] **Step 5:** commit `feat(server): la búsqueda de mails importa capturas del cupón del crédito`.

### Task 3: el cliente de iCloud junta imágenes de mails propios

**Files:**
- Modify: `server/src/icloud/icloudClient.ts`
- Test: `server/src/icloud/icloudClient.test.ts` (el helper `open` pasa `selfAddresses: [USER]`)

**Interfaces:**
- Consumes: `isImageFile` (Task 1), `normalizeEmail` (`server/src/auth/authConfig.ts`).
- Produces: `IcloudClientOptions.selfAddresses: string[]`; `collectImapImageParts(node: MessageStructureObject): MailPdfPart[]`; `IcloudCandidate.imageParts: IcloudAttachmentPart[]`.

- [ ] **Step 1: Tests que fallan**
  - `collectImapImageParts`: `"encuentra PNG y JPG por tipo o por nombre, en cualquier nivel, y deja afuera PDFs y HTML"`; `"una imagen sin nombre recibe uno por su parte"` (`imagen-<parte>`).
  - `openIcloudClient`: `"un mail tuyo con una captura se lista y la imagen se baja por UID en su carpeta"`: remitente `USER`, nodo `image/png`. `getMessage` devuelve `pdfParts: []` e `imageParts` con esa parte; `downloadPart` devuelve `pdf:<uid>:<parte>`.
  - `"las imágenes de otros remitentes no se listan ni se bajan"`: remitente `otra-persona@example.com` con solo una imagen → `listMessageIds` devuelve `[]` y `download` no se llama.
  - `"tu dirección cuenta como propia aunque cambien las mayúsculas"`: remitente `USER.toUpperCase()` → se lista.
  - `"un mail tuyo con PDF y captura devuelve las dos partes"`.
  - El test existente `"lista solo los mails con PDF…"` sigue igual: un mail ajeno con PDF se lista con `imageParts: []`.
- [ ] **Step 2:** `bunx vitest run server/src/icloud/icloudClient.test.ts` → FAIL.
- [ ] **Step 3:** implementar. `toCandidate` recibe si el remitente es propio, junta `imageParts` solo en ese caso y devuelve `null` si no hay PDFs, certisend ni imágenes. Las imágenes son partes `kind: "attachment"`, así que `downloadPart` no cambia.
- [ ] **Step 4:** `bunx vitest run server/src/icloud` → PASS.
- [ ] **Step 5:** commit `feat(server): iCloud lista las capturas de los mails que te mandás`.

### Task 4: las direcciones propias salen del entorno

**Files:**
- Modify: `server/src/icloud/icloudConfig.ts`, `server/src/icloud/icloudSource.ts`
- Test: `server/src/icloud/icloudConfig.test.ts`, `server/src/icloud/icloudSource.test.ts`

**Interfaces:**
- Produces: `icloudSelfAddresses(env: NodeJS.ProcessEnv): string[]` (`ICLOUD_USER` y `OWNER_EMAIL` normalizados, sin vacíos ni repetidos).

- [ ] **Step 1: Tests que fallan**
  - `icloudSelfAddresses`: `{ ICLOUD_USER: " Usuario@iCloud.com ", OWNER_EMAIL: "owner@example.com" }` → `["usuario@icloud.com", "owner@example.com"]`. Sin `OWNER_EMAIL` → solo la de iCloud. Las dos iguales → una sola.
  - `icloudSourceSetup`: `"abre el cliente con tu dirección de iCloud y la del owner como remitentes propios"`: el `open` falso recibe `selfAddresses` con las dos.
- [ ] **Step 2:** `bunx vitest run server/src/icloud` → FAIL.
- [ ] **Step 3:** implementar `icloudSelfAddresses` y pasarlo en `openClient` de `icloudSourceSetup`.
- [ ] **Step 4:** `bunx vitest run server/src/icloud` → PASS.
- [ ] **Step 5:** commit `feat(server): las capturas se toman de tus direcciones de iCloud y del owner`.

### Task 5: verificación final

- [ ] `bunx vitest run`, `bun run typecheck` y `bun run build` en verde.
- [ ] Contra el iCloud real, en solo lectura: con una captura que te mandaste a vos, un script en el scratchpad abre el cliente con `icloudSourceSetup(env)` y llama a `listMessageIds` y `getMessage` (sin `syncMail`). Ese mail tiene que aparecer con su imagen en `imageParts`, y la imagen, leída con `recognizeImage` + `toLines` + `icbcMortgageImageParser`, tiene que dar la cuota. No se escribe nada en la base.
- [ ] Push de la rama `feat/cupon-captura-por-mail`.
