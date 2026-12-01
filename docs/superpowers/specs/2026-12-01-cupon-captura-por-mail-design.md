# Captura del cupón del crédito por mail — diseño

Fecha: 2026-12-01
Estado: aprobado (cambio chico)

## Objetivo

Desde la cuota de septiembre de 2026 el cupón del crédito hipotecario ya no llega como PDF: es una
captura de la app del banco que hay que subir a mano en Importar. La idea es que la captura entre
sola. Te la mandás por mail desde el celular y la búsqueda de mails de iCloud la importa igual que
la carga manual.

## Qué cambia

- La búsqueda de iCloud toma, además de los PDFs, los adjuntos de imagen (PNG, JPG o HEIC, los mismos
  formatos que acepta Importar). Lo hace **solo en mails cuyo remitente sos vos**: la dirección de
  iCloud (`ICLOUD_USER`) o la del usuario owner (`OWNER_EMAIL`). La comparación ignora mayúsculas.
- Cada imagen pasa por `importCouponImage`: OCR, control de sumas y control contra el cupón anterior.
  Se guarda como un `MortgageCoupon` más, con el mismo dedupe por hash.
- Si la imagen no es un cupón, queda en el resultado de la búsqueda como salteada, con el motivo del
  importador («No se reconoció la captura del cupón»).
- Si el OCR falla (`OcrFailedError`, `OcrUnavailableError`), el adjunto queda como **fallido** y no
  como salteado. Así la próxima búsqueda lo reintenta: una caída de Google Vision no lo pierde.
- Los errores de una captura reconocida (sumas que no cierran, cuota que no sigue, falta el cupón
  anterior) cuentan como tipo `coupon`, igual que un cupón PDF con formato inesperado.

## Enfoques

1. **Imágenes solo de mails propios (elegido).** Evita mandar a Google Vision fotos y logos de mails
   de otros remitentes y deja el costo del OCR acotado a lo que mandás vos.
2. Cualquier imagen del INBOX. Descartado: manda imágenes ajenas a Google y llena el resultado de
   salteados.
3. Una carpeta dedicada (`ICLOUD_MAILBOXES`). Descartado: obliga a mover el mail a mano, que es lo
   que se quiere evitar.

## Fuera de alcance

- Gmail: la tarjeta está oculta en Importar. Su cliente sigue devolviendo solo PDFs.
- El calendario de búsquedas automáticas (`MAIL_SYNC_DAYS`) no cambia. Si la ventana no incluye el día
  del débito, la captura entra en la próxima búsqueda programada o con «Buscar ahora».
- Textos del cliente: el resultado de la búsqueda ya muestra cada adjunto con su nombre, estado y tipo.

## Decisiones del implementador

- `MailMessage` suma `imageParts` al lado de `pdfParts`, en vez de renombrar todo a «parts»: el cambio
  queda acotado y Gmail devuelve `imageParts: []`.
- Los formatos de imagen se comparten entre `POST /api/import` y el cliente de iCloud en un módulo
  propio (`server/src/import/imageFiles.ts`).
- Las imágenes usan el mismo tope de 15 MB que los PDFs.
