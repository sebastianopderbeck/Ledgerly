# Precio automático de inversiones — diseño

Fecha: 2026-12-04. Estado: para aprobar.

## Objetivo

Hoy cada inversión (bonos, acciones o cripto) lleva su valor anotado a mano: el usuario tiene que mirar el broker o
el exchange y cargar el número cada tanto. Para lo que compra y mantiene (holding) quiere elegir el **instrumento**
(AL30, GGAL, BTC…), anotar **cuánto puso** y que el **valor de hoy se actualice solo** con el precio de mercado.

El valor sale de **cantidad × precio**, no del monto. Por eso la app necesita la cantidad de cada compra y de cada
venta: el usuario anota el monto, la app **propone la cantidad** con el precio de ese día y el usuario la corrige
si el comprobante dice otra cosa.

## No objetivos

- **Pagos de renta y amortización de bonos.** El usuario eligió que, cuando llegue el momento, la app sepa el
  cronograma de pagos de cada bono. No hay fuente gratuita con esos flujos (se revisaron todos los endpoints de
  data912), así que habría que mantenerlos a mano en el código. Como el usuario todavía no tiene bonos y dijo que no
  le da tanta importancia, **queda para cuando cargue el primero**. Mientras tanto los bonos tienen precio
  automático y el día de pago su valor baja como si fuera una pérdida (ver Avisos).
- Obligaciones negociables, letras y dólar cable: no hay historial de precios para ellas (ver Fuentes).
- Dividendos de acciones y CEDEARs, staking o rendimientos de cripto.
- **Splits y cambios de ratio de CEDEARs** (decisión mía). El historial de data912 está ajustado hacia atrás: en
  AAPL y KO (CEDEARs) no hay ningún salto mayor al 40 % entre días en todo el historial, pese a los cambios de ratio.
  Después de un split, una cantidad anotada con la base vieja queda mal valuada en toda la historia; se arregla
  corrigiendo la cantidad de cada movimiento por el factor del split, con la corrección que ya existe. No hay
  detector automático.
- Errores puntuales de la fuente: el historial de GGAL tiene un día con el precio a la mitad (2023-08-03) que vuelve
  al día siguiente. Si cae en una fecha valuada, esa valuación sale mal; no se filtra (decisión mía).
- Comisiones del broker como concepto propio: quedan dentro del monto anotado.
- Brokers o cuentas como entidad. Una inversión es un instrumento.
- Cambiar cómo se calcula el puente, el rendimiento o Patrimonio.

## Anti-objetivos

- Que un error o una caída de la fuente de precios muestre un valor inventado. Si no hay precio, queda el último
  valor generado y la página lo avisa.
- Que el usuario tenga que cargar el valor a mano en una inversión con instrumento.
- Que una inversión en dólares se valúe con un precio en pesos sin convertir (o al revés): un error de ×1.500.

## Decisiones tomadas

Las de la conversación:

- **Al comprar o vender se anota el monto; la app propone la cantidad** con el precio del día y se puede corregir.
- **Enfoque 1: valores generados sobre las inversiones de hoy** (ver Enfoques). El activo de tipo `inversion` suma
  el instrumento y la cantidad de cada movimiento; el servidor regenera la lista de valuaciones que hoy se carga a
  mano.
- **Los pagos de bonos se resolverán con el cronograma en la app**, pero más adelante (ver No objetivos).

Las mías están marcadas como «decisión mía» en cada sección. Las principales:

- Cada inversión sigue un solo instrumento; el nombre arranca con el ticker y se puede cambiar. **Puede haber dos
  inversiones con el mismo ticker** (por ejemplo, en dos brokers), como ya prevé el diseño de Inversiones.
- La moneda sigue siendo la que elige el usuario (Pesos / Dólares); el precio se convierte con el MEP del día.
- El valor se regenera en cada alta o corrección, en el cron diario y con el botón de actualizar datos.
- La carga a mano sigue para las inversiones sin instrumento.

## Enfoques considerados

| Enfoque | Qué es | A favor | En contra |
| --- | --- | --- | --- |
| **1. Valuaciones generadas** (elegido) | `instrumento` en el activo y `cantidad` en cada movimiento; el servidor arma las valuaciones con el historial de precios | El puente, Patrimonio, los avisos y el historial leen las mismas valuaciones y no cambian | Las valuaciones de estas inversiones no se corrigen a mano: se regeneran |
| 2. Valor calculado al vuelo | Sin valuaciones guardadas; caché de precios por día y cantidad × precio en cada cálculo | El más exacto para cualquier fecha | Reescribe el núcleo del puente y la valuación de Patrimonio; suma una colección de caché |
| 3. Entidad `Holding` aparte | Modelo, endpoints y editor propios para instrumentos | Separa lo manual de lo automático | Duplica valuación, conversión MEP y editor; Patrimonio suma otra fuente |

El diseño de Inversiones (`2026-12-01-inversiones-design.md`) dejaba los instrumentos con precio automático como
no objetivo y sugería el 3 para este momento. Lo que faltaba era la cantidad; el 1 la agrega sin duplicar nada, y el
usuario no tiene inversiones cargadas (verificado en la base real), así que no hay datos que migrar.

## Cómo queda hoy (punto de partida)

- **Modelo**: `ManualAsset` en `server/src/db/models.ts` con `tipo`, `moneda`, `clase` (`bonos | acciones |
  cripto | null`), `valuaciones: [{ fecha, monto }]` y `movimientos: [{ _id, fecha, tipo: aporte | retiro, monto
  }]`. DTOs y schemas en `shared/src/dtos.ts` (`manualAssetDtoSchema`, `manualAssetCreateSchema`,
  `manualAssetUpdateSchema`, `investmentMovementCreateSchema`, `investmentMovementUpdateSchema`).
- **API**: `server/src/http/routes/netWorth.ts`, CRUD de activos, valuaciones y movimientos bajo
  `/api/net-worth/assets`, y `GET /api/net-worth/investments` (puente).
- **Cálculo**: `server/src/stats/investments.ts`. El valor de «hoy» es la última valuación `≤ hasta`; el de inicio,
  la última `≤ desde`. Un movimiento con fecha posterior a la última valuación genera el aviso
  `aportes_sin_valor`; una última valuación de hace más de `VALOR_VIEJO_DIAS` (30) genera `valor_viejo`. La
  conversión usa el MEP de cada fecha (`createMepResolver`, `mepOnDates` en `server/src/fx/mepOnDate.ts`, serie
  `usd_mep`).
- **Una valuación en la fecha de un movimiento es el valor después del movimiento** (por eso el alta de un aporte
  acepta `valor` opcional).
- **Cron**: `GET /api/cron/macro` (Vercel, `0 10 * * *` UTC) corre `backfillMacro()`. El botón de actualizar datos
  llama a `POST /api/macro/refresh` → `refreshMacroData(userId)`.
- **Cliente**: página `client/src/pages/InvestmentsPage.tsx` con «Anotar aporte» (`InvestmentMovementSheet`),
  «Anotar valor» (`InvestmentValueSheet`) y «Agregar inversión» (`ManualAssetEditor`, con origen «Ya la tenía al
  empezar el año» / «La pongo ahora»). Dominio en `client/src/investments.ts`, `client/src/investmentForms.ts` y
  `client/src/netWorth.ts`.

## Fuentes de precio (verificado el 2026-12-04)

| Fuente | Qué da | Moneda nativa | Unidad del precio |
| --- | --- | --- | --- |
| `https://data912.com/live/arg_bonds` | precio actual de bonos soberanos y provinciales (`symbol`, `c`) | ARS (variante `…D` en USD MEP) | cada 100 nominales |
| `https://data912.com/live/arg_stocks` y `/live/arg_cedears` | precio actual de acciones y CEDEARs | ARS | por acción o CEDEAR |
| `https://data912.com/historical/bonds/{ticker}` | cierres diarios (`date`, `c`) desde 2021 | la del ticker | cada 100 nominales |
| `https://data912.com/historical/stocks/{ticker}` y `/historical/cedears/{ticker}` | cierres diarios | ARS | por unidad |
| `https://data-api.binance.vision/api/v3/klines?symbol={BASE}USDT&interval=1d` | cierres diarios de cripto | USD (USDT) | por unidad |
| `https://data-api.binance.vision/api/v3/ticker/price` | precio actual de todos los pares | — | por unidad |

Lo que se encontró al probarlas:

- **El historial solo existe para el ticker en pesos** de acciones y CEDEARs (`GGAL`, `AAPL` responden; `GGALD`,
  `YPFDD`, `SPYD` no). Para bonos responden las dos variantes (`AL30`, `AL30D`). Obligaciones negociables
  (`arg_corp`) y letras (`arg_notes`) no tienen historial.
- **data912 responde 200 con `{"Error": "..."}`** cuando no tiene un ticker: hay que tratar ese cuerpo como «sin
  datos», no solo el status.
- data912 es un servicio no oficial y gratuito, sin garantías.
- `data-api.binance.vision` es el espejo público de datos de mercado de Binance, sin restricción por país (decisión
  mía: evita el bloqueo de `api.binance.com` a IPs de algunos países).
- Las convenciones de sufijos no sirven para deducir la moneda de un ticker: `YPFD` es YPF **en pesos** y `YPFDD` en
  dólares; las ON usan `O`/`D`/`C`.

**Regla de precio (decisión mía).** Cada instrumento se identifica por su **ticker en pesos** (BYMA) o su **base**
(cripto, contra USDT). El precio en la moneda de la inversión es el precio nativo convertido con el **MEP de esa
fecha** cuando las monedas difieren (ARS → USD dividiendo, USD → ARS multiplicando). Así no hace falta deducir la
moneda del ticker, se usa el historial que sí existe y un bono en dólares queda valuado con `AL30 / MEP` (que es,
justamente, cómo se define el MEP).

## Modelo de datos

### `ManualAsset` (solo tipo `inversion`)

- `instrumento`: `{ ticker, fuente, cantidadInicial, desde, ultimoPrecio, pendiente } | null`, por defecto `null`.
  - `ticker`: string en mayúsculas (`AL30`, `GGAL`, `AAPL`, `BTC`).
  - `fuente`: `"bonos" | "acciones" | "cedears" | "cripto"`. Define el endpoint de historial y la unidad del precio
    (100 para `bonos`, 1 para el resto).
  - `cantidadInicial`: número `≥ 0`. Lo que ya tenía a la fecha `desde` sin haberlo anotado como aporte (origen
    «Ya la tenía al empezar el año»). `0` con el origen «La pongo ahora».
  - `desde`: fecha ISO del alta (la fecha de la primera valuación).
  - `ultimoPrecio`: `{ fecha, precio } | null`. El precio por unidad, en la moneda del activo, usado para la última
    valuación generada, y la fecha de **ese cierre** (o la de hoy si vino de la lista en vivo). Lo escribe cada
    regeneración exitosa.
  - `pendiente`: boolean, por defecto `false`. `true` cuando un cambio del usuario (alta, movimiento,
    `cantidadInicial`) se guardó pero la regeneración falló; vuelve a `false` con la próxima regeneración exitosa.
- `movimientos[].cantidad`: número `> 0`, opcional en el modelo, **obligatorio cuando el activo tiene
  instrumento**. Es lo que compró (aporte) o vendió (retiro).

**Compatibilidad de clase y fuente:** `bonos` → `fuente: "bonos"`; `acciones` → `"acciones"` o `"cedears"`;
`cripto` → `"cripto"`.

**Inmutables después del alta (decisión mía):** el instrumento (ticker y fuente) y la moneda, igual que hoy la
moneda. `cantidadInicial` se puede corregir. Cambiar el `tipo` de una inversión con instrumento a otro tipo se
rechaza (409), igual que hoy con movimientos.

### Shared

- `instrumentSourceSchema = z.enum(["bonos", "acciones", "cedears", "cripto"])` y la unidad por fuente
  (`INSTRUMENT_PRICE_UNIT`).
- `manualAssetDtoSchema` suma `instrumento` (nullable, con `ultimoPrecio` y `pendiente`) y `movimientos[].cantidad`
  (nullable).
- `investmentWarningSchema` suma `precio_pendiente`.
- `manualAssetCreateSchema` suma `instrumento?: { ticker, fuente, cantidad }` (`cantidad` es la tenencia inicial o
  la del aporte inicial, según `aporteInicial`). Regla: solo con `tipo: "inversion"` y con fuente compatible con la
  clase.
- `investmentMovementCreateSchema` y `investmentMovementUpdateSchema` suman `cantidad?: number`. El servidor la
  exige si el activo tiene instrumento y rechaza `valor` en ese caso.
- `manualAssetUpdateSchema` suma `cantidadInicial?: number`.
- DTOs nuevos: `InstrumentOptionDTO = { ticker, fuente }` e `InstrumentPriceDTO = { fecha, precio, unidad }`
  (precio nativo convertido a la moneda pedida, por la unidad de la fuente).

## Generación de valuaciones

Una función pura en el servidor (`server/src/stats/instrumentValuations.ts`):

```
instrumentValuations(asset, cierres, mep, hoy, precioActual?) → AssetValuationDTO[]
```

- **Tenencia en una fecha `d`**: `cantidadInicial` (si `d ≥ desde`) + Σ cantidad de aportes con `fecha ≤ d` − Σ
  cantidad de retiros con `fecha ≤ d`.
- **Fechas a valuar**: `desde`, la fecha de cada movimiento, el último día de cada mes entre `desde` y `hoy`, y `hoy`.
  Sin duplicados.
- **Precio en `d`**: el último cierre con fecha `≤ d` y **a 7 días o menos de `d`** (fines de semana y feriados),
  convertido a la moneda del activo con el MEP de `d` si hace falta, dividido por la unidad. Para `hoy`,
  `precioActual` (de la lista en vivo) si se pasa; si no, el último cierre con la misma regla.
- **Una fecha sin cierre a 7 días o menos no se genera** (decisión mía), tampoco `hoy`. Así un ticker que dejó de
  cotizar (suspendido, bono vencido) no aparece con un valor congelado fechado hoy: la última valuación queda en la
  última fecha con precio y salta el aviso `valor_viejo`.
- **Valor**: tenencia × precio, redondeado a centavos.
- Si la función no genera ninguna valuación, el llamador **no** pisa las valuaciones guardadas. Devuelve también el
  `ultimoPrecio` de la última fecha generada.

Las valuaciones generadas **reemplazan por completo** la lista `valuaciones` del activo. La regla de hoy («la
valuación en la fecha de un movimiento es el valor después del movimiento») se cumple porque la tenencia en esa
fecha ya incluye el movimiento.

**Validación de ventas:** un retiro cuya cantidad deje la tenencia negativa en cualquier fecha se rechaza (400,
«Vendés más de lo que tenías a esa fecha»). Aplica al alta, a la corrección y al borrado de un aporte, y a bajar
`cantidadInicial`.

### Cuándo se regenera

1. Al crear el activo, y al crear, corregir o borrar un movimiento o cambiar `cantidadInicial`: en el mismo request,
   después de guardar. Si la fuente falla, el cambio se guarda igual, las valuaciones quedan como estaban y el
   activo queda con `instrumento.pendiente: true` (decisión mía). No alcanza con el aviso `aportes_sin_valor` que ya
   existe: el cron escribe todos los días una valuación con fecha de hoy y los movimientos no pueden ser futuros,
   así que un aporte de hoy (o uno con fecha pasada, corregido o borrado) quedaría contado en el puente sin estar en
   el valor, y la página mostraría una pérdida falsa sin avisar.
2. En el cron diario: `GET /api/cron/macro` corre `backfillMacro()` y después regenera **todos** los activos con
   instrumento de todos los usuarios (decisión mía: reusa el cron existente; a las 7:00 de Argentina toma el cierre
   del día hábil anterior).
3. Con el botón de actualizar datos: `refreshMacroData(userId)` regenera los activos con instrumento del usuario
   usando el precio en vivo para `hoy`. El resultado (`MacroRefreshDTO`) suma cuántas inversiones se actualizaron y
   cuáles fallaron, para el resumen que ya muestra el botón.

Dentro de una corrida, el historial de cada ticker se baja una sola vez aunque lo usen varios activos.

## API

Bajo `/api/net-worth`, junto a lo que ya existe:

- `GET /instruments?clase=bonos|acciones|cripto` → `InstrumentOptionDTO[]`, ordenado por ticker.
  - `bonos`: símbolos de `live/arg_bonds` sin sus variantes en otra moneda (se descarta `X` si termina en `D` o `C`
    y `X` sin la última letra también está en la lista).
  - `acciones`: lo mismo sobre `live/arg_stocks` (fuente `acciones`) y `live/arg_cedears` (fuente `cedears`).
  - `cripto`: bases de los pares `…USDT` de `ticker/price`.
  - Caché en memoria de 10 minutos (decisión mía).
- `GET /instruments/:fuente/:ticker/price?fecha=YYYY-MM-DD&moneda=ARS|USD` → `InstrumentPriceDTO`: el cierre `≤
  fecha` (hasta 7 días atrás) convertido a `moneda`. 404 si el ticker no tiene historial (el formulario lo usa
  para avisar que ese instrumento no se puede seguir). 503 si la fuente no responde.
- Altas y correcciones existentes suman los campos del modelo. Para un activo con instrumento:
  - `PATCH /assets/:id` con `valuacion` → 409 «El valor de esta inversión se calcula solo».
  - `DELETE /assets/:id/valuations/:fecha` → 409 con el mismo mensaje.

## Cliente

### Agregar inversión (`ManualAssetEditor`)

Con tipo `inversion` y una clase elegida, aparece **Instrumento**: un autocompletado con `GET /instruments` de la
clase, más la opción «Sin instrumento (valor a mano)», que deja todo como hoy.

```
Nueva inversión
  Tipo         [ Inversiones ▾ ]
  Clase        [ Acciones    ▾ ]
  Instrumento  [ GGAL        ▾ ]        ← nombre arranca en «GGAL»
  Moneda       ( Pesos | Dólares )
  Origen       ( Ya la tenía al empezar el año | La pongo ahora )
  Fecha        [ 2026-12-03 ]
  Monto        [ $ 500.000 ]            ← con «Ya la tenía»: lo que valía en esa fecha
  Cantidad     [ 108 ] acciones         ≈ $ 4.625 c/u (cierre del 03/12) · editable
```

- Al tener instrumento, fecha, moneda y monto, el formulario pide el precio y **propone la cantidad** (`monto /
  precio`). Si el usuario edita la cantidad, deja de recalcularse sola hasta que cambie el instrumento, la fecha o
  la moneda.
- Redondeo de la cantidad propuesta (decisión mía): hacia abajo, en nominales enteros para bonos y unidades enteras
  para acciones y CEDEARs; hasta 8 decimales para cripto.
- El texto de unidad sale de la fuente: «nominales» (precio «c/100»), «acciones», «CEDEARs», la base de cripto
  («BTC»).
- Con origen «Ya la tenía», la cantidad va a `cantidadInicial` y no se crea aporte (igual que hoy). Con «La pongo
  ahora», se crea el aporte inicial con monto y cantidad.
- Si el precio da 404, el formulario avisa que ese instrumento no tiene historial y no deja guardarlo con
  instrumento.

### Anotar aporte o retiro (`InvestmentMovementSheet`)

Para una inversión con instrumento, el campo opcional «Valor de la inversión después del aporte» se reemplaza por
**Cantidad** (comprada o vendida), propuesta igual que en el alta. Para un retiro, el texto ayuda con la tenencia a
esa fecha («Tenías 108 acciones»).

### Anotar valor y corregir valuaciones

- «Anotar valor» no lista las inversiones con instrumento; si todas lo tienen, el botón se deshabilita con un texto
  que explica que el valor se calcula solo.
- En el editor, el historial de valuaciones de una inversión con instrumento se muestra sin botones de borrar ni de
  corregir.

### Tabla por clase

Cada inversión con instrumento muestra su tenencia y `ultimoPrecio` («108 GGAL · $ 4.625 al 03/12»). En la clase
Bonos, si alguna inversión tiene instrumento, una nota: «Los pagos de renta y amortización todavía no se descuentan:
el día de pago el valor baja» (decisión mía).

## Avisos

- **`precio_pendiente`** (nuevo, en `investmentWarningSchema` y en las alertas por activo de `buildInvestments`):
  cuando el activo tiene `instrumento.pendiente`. Texto: «GGAL: falta actualizar el precio; el último cambio
  todavía no está en el valor». Al guardar, si el activo devuelto viene con `pendiente`, la hoja muestra además un
  aviso no bloqueante («Se guardó; el precio se actualiza cuando la fuente responda»).
- `valor_viejo` (ya existe): para inversiones con instrumento mide la antigüedad de **`ultimoPrecio.fecha`** (no la
  de la valuación) con umbral de **7 días** (decisión mía: el cron corre todos los días; una semana sin precio indica
  que la fuente está caída o que el ticker dejó de cotizar). Las manuales siguen con 30 días sobre la última
  valuación.
- `aportes_sin_valor` (ya existe): sin cambios; en inversiones con instrumento no debería aparecer.

## Capas (convenciones del repo)

- **Dominio servidor, sin Express ni Mongo**, con spec al lado: `server/src/stats/instrumentValuations.ts`
  (tenencia, fechas, valuaciones, validación de ventas) y fuentes en `server/src/fx/` (`instrumentPrices.ts`:
  historial, precio en vivo, listado; con `fetch` mockeado en los tests como `dollarRate.test.ts`).
- **Dominio cliente, sin React**, con spec al lado: un módulo propio (por ejemplo `client/src/instrumentQuantity.ts`)
  con la cantidad propuesta, el redondeo, la etiqueta de unidad y el texto de precio; los textos y reglas nuevas de
  formularios en `client/src/investmentForms.ts` / `client/src/netWorth.ts`.
- **Hooks**: `useInstrumentOptions(clase)` y `useInstrumentPrice(fuente, ticker, fecha, moneda)` en
  `client/src/api/hooks.ts`; la propuesta de cantidad en el hook del formulario.
- **Componentes** solo con JSX, estado de UI y eventos.
- **Fixtures sin datos reales** (montos, cantidades y tickers inventados o genéricos).

## Queda en manos del builder

- Los nombres exactos de funciones, archivos y campos de DTOs nuevos que no fija este documento.
- Si la regeneración del cron corre en paralelo o en serie entre tickers (respetando el límite de 300 s de Vercel).
- Cómo se ve el autocompletado de instrumentos en el celular.
- El orden de los commits (servidor primero parece natural).
