# Trading — diseño

Fecha: 2026-12-02
Estado: borrador, pendiente de aprobación.

Mockup elegido: **A + C, «cada trade es un trade»**, en
`.superpowers/brainstorm/60333-1796221424/content/layout-v2.html` (árbol principal, fuera de git). Las solapas
que muestra el mockup arriba no son las reales de la app: ver Página.

## Objetivo

Una solapa nueva, **Trading**, en la sección Patrimonio, que conteste una sola pregunta: **¿el trading me da o
me saca plata?**

La respuesta sale del export «Transaction History» del exchange (una carpeta o un zip con varios CSV, uno por
cuenta), que el usuario sube en Importar. La página muestra:

1. el **veredicto**: «En 2026 el trading te sacó X USDT», con lo que puso, lo que sacó y lo que queda;
2. **indicadores de trades**: cantidad, ganados, ganancia promedio y pérdida promedio;
3. un **puente** (cascada) de dónde salió el resultado;
4. un **aviso** cuando un solo trade borró más de lo que sumaron todos los ganados;
5. una **tabla por moneda**;
6. la **lista de trades**.

## No objetivos

- Pasar a pesos o a dólar MEP. Todo va en **USDT**, como viene el export (el usuario no lo pidió y se puede
  sumar después).
- Conectar Trading con el puente de Inversiones o con Patrimonio. Trading es una vista aparte; así no se cuenta
  dos veces si el exchange ya está cargado como inversión cripto.
- Asignar comisiones y funding a cada trade. El export no dice a qué posición pertenecen: van como costos del
  período y por moneda.
- Precio de entrada, tamaño, apalancamiento o riesgo por operación: el export no los trae.
- El detalle de las operaciones del copy trading: el export solo trae la plata que entra y sale del copy.
- Ganancias o pérdidas de posiciones abiertas: el export solo trae saldos después de cada movimiento.
- Futuros Coin-M y cuentas en otros activos que no sean USDT (hoy vienen vacías). Se ignoran y se cuentan en el
  resumen de la importación.
- Importar el export por mail.

## Anti-objetivos

- Contar como plata del usuario la de demo (`VST`) o la que regala el exchange (Trial Fund, Bonus).
- Contar como depósito o retiro una transferencia entre cuentas propias del exchange (Fund ↔ Futuros ↔ Spot ↔
  copy).
- Comparar copy trading contra trading propio. El usuario lo descartó: **cada trade es un trade**. El copy
  aparece una sola vez, como una barra del puente.
- Duplicar movimientos al subir un export que se superpone con uno anterior.

## Decisiones tomadas

Las de la conversación:

- **La pregunta es «¿me da o me saca plata?»** El número de arriba es lo que sacó más lo que queda, menos lo
  que puso.
- **Layout: A + C** (ver mockup): veredicto, indicadores de trades, puente, aviso, tabla por moneda y lista de
  trades.
- **Cada trade es un trade**, sin separar copy de trading propio.
- **El copy trading va como una sola barra del puente, «Copy trading (sin detalle)»**, fuera de la lista de
  trades y de los indicadores, con una aclaración (opción 1 de tres: la 2 lo metía como un trade que inflaba los
  promedios y la 3 lo dejaba afuera y cambiaba el veredicto).
- **Enfoque 1**: el export se importa y se guarda como datos propios (ver Enfoques).
- **Una sola cuenta del exchange por usuario.** Un export de otra cuenta se rechaza (ver Importación).

Las mías están marcadas como «decisión mía» en cada sección.

## Enfoques considerados

| Enfoque | Qué es | A favor | En contra |
| --- | --- | --- | --- |
| **1. Importar el export como datos propios** (elegido) | Importar acepta CSV y zip; cada fila va a una colección nueva sin duplicar; las cuentas se hacen en el servidor | Se usa como el resto de la app (se sube una vez y queda), sirve desde el celular, respeta el filtro de año, un export nuevo se superpone sin duplicar | Importar hoy solo acepta PDF e imágenes: hay que sumar CSV y zip |
| 2. Lo mismo y además cargar depósitos y retiros como aportes de una inversión cripto | Trading alimenta el puente de Inversiones | Queda conectado con Inversiones | Mezcla datos importados con los que se cargan a mano en el mismo activo y choca en cada reimportación; la spec de Inversiones dejó «cuentas o exchanges» como no objetivo |
| 3. Todo en el navegador | Se arrastra la carpeta en la solapa y se calcula ahí, sin guardar | Lo más rápido de hacer | Hay que volver a subir los archivos cada vez; desde el celular no se tienen |

Se eligió el 1. La conexión con Inversiones se puede sumar después sin rehacer nada.

## Cómo queda hoy (punto de partida)

- **Importar** (`server/src/http/routes/import.ts`): `POST /api/import` con un solo archivo (`uploadSingleFile`,
  multer en memoria, `MAX_UPLOAD_BYTES` = 4 MB). El `fileFilter` acepta solo PDF o imágenes y responde 400 con
  «Sólo se aceptan PDF o imágenes (PNG, JPG, HEIC)». Los errores de ingesta (`IngestionError`) salen como 422.
  La respuesta es un `importResultUnionSchema` discriminado por `kind` (`coupon`, `statement`, `auto`,
  `payslip`) con `status: "imported" | "duplicate"`.
- **Cliente** (`client/src/components/FileDropzone.tsx`): un archivo por vez, acepta PDF, PNG, JPG y HEIC con el
  mismo mensaje de error.
- **Archivos importados**: `importedFileKindSchema` (`shared/src/dtos.ts`) tiene los cuatro tipos, y
  `server/src/http/routes/imports.ts` tiene un `deleters` por tipo (por ejemplo, borrar un resumen borra sus
  movimientos).
- **Modelos** (`server/src/db/models.ts`): cada esquema usa el plugin `userScoped` (la app es multiusuario) y
  los movimientos de tarjeta llevan `fingerprint`.
- **Filtro de año**: `parseYears` en `server/src/http/yearFilter.ts`. En el cliente, `investmentPeriod` en
  `client/src/investments.ts` pasa la selección a `{ desde, hasta }` con `hasta` recortado a hoy.
- **Componentes para reusar**: `Kpi` y `KpiGrid`, `ChartCard`, `InvestmentBridgeChart` (puente con nivo, barra
  base transparente más barra de valor) y el patrón tabla en compu / tarjetas en el celular.
- **Navegación** (`client/src/components/layout/navItems.ts`): la sección Patrimonio tiene las solapas
  Patrimonio, Inversiones y Contexto.
- El servidor no tiene dependencias para leer CSV ni zip.

## El export

Una carpeta `Transaction_History_<uid>_<id>_<fecha>` con seis CSV en UTF-8 **con BOM**. Las filas vienen de la
más nueva a la más vieja. La hora viene en la zona que dice el encabezado (`Time(Asia/Shanghai)`). Un campo
`remark` puede tener **saltos de línea dentro de comillas**.

| Archivo | Encabezado | Cuenta |
| --- | --- | --- |
| `Fund_Account.csv` | `UID,type,amount,new_available_amount,asset_name,Time(…),remark` | `fund` |
| `Wealth_Account.csv` | `UID,type,amount,new_available_amount,asset_lock_amount,asset_name,Time(…),remark` | `wealth` |
| `Spot_Account.csv` | `Time(…),type,Amount,newAvailableAmount,Assets` | `spot` |
| `USDⓢ_M_Perpetual_Futures.csv` | `Time(…),type,Details,Amount,newAvailableAmount,Assets,Futures` | `perp_usdt` |
| `Standard_Futures.csv` | el mismo de futuros | `standard` |
| `Coin_M_Perpetual_Futures.csv` | el mismo de futuros | `perp_coin` |

- **Cuenta**: por el encabezado. Los tres de futuros comparten encabezado y se distinguen por el nombre del
  archivo: `Coin_M` → `perp_coin`, `Standard` → `standard`, y cualquier otro `Perpetual_Futures` → `perp_usdt`
  (decisión mía: no depender del carácter `ⓢ`, que puede llegar cambiado). Un CSV que no se reconoce da 422 con
  «No reconozco este CSV del exchange».
- **Saldo**: `new_available_amount` / `newAvailableAmount` es el saldo de **ese activo** en **esa cuenta**
  después del movimiento (verificado: una comisión de apertura baja el saldo solo en la comisión, o sea que no
  descuenta margen ni suma resultado no realizado).
- **Símbolo**: `Futures` (`BTC-USDT`); la moneda es lo que está antes del guion.

### Clasificación de filas

Solo cuentan las filas con activo `USDT`. Las demás (`VST` es plata de demo) se guardan pero se ignoran y se
cuentan en el resumen de la importación.

| Cuenta | `type` | Categoría |
| --- | --- | --- |
| `fund` | `Deposit` | **depósito** (lo que puso) |
| `fund` | `Withdraw` | **retiro** (lo que sacó) |
| `perp_usdt`, `standard` | `Realized PnL` | **trade** (cierre) |
| `perp_usdt`, `standard` | `Forced liquidation` | **trade** (liquidado) |
| `perp_usdt`, `standard` | `Trading fee` | **comisión** |
| `perp_usdt`, `standard` | `Funding Fee` | **funding** |
| cualquiera | `Trial Fund`, `Bonus Profit` | **regalo** del exchange |
| cualquiera | `Transfer`, `Transfer in`, `Transfer out`, `Copy Trading transfer`, `Spot Account -> Fund Account`, `Perp Futures Copy Trading funds invested` / `increased` / `reduced`, `From application`, `Transfer from Fund Account to Perpetual Futures Account` | **interno** (no cambia el resultado) |
| cualquiera | otro | **desconocido** |

La regla de los internos se escribe por patrón (`/transfer|copy trading|->|from application/i`) más la lista
exacta en un test (decisión mía). Los desconocidos se guardan y se cuentan en `avisos.desconocidos` (ver
Cálculo).

## Modelo de datos

### `TradingImport`

Un documento por export subido (un zip o varios CSV juntos son una sola importación): `userId`, `uid` (la
cuenta del exchange, ver Importación), `fileName` (el del zip, o el de la carpeta o el primer CSV),
`uploadedAt`, `desde` y `hasta` (primera y última fecha de sus filas), `nuevos`, `repetidos`, `ignorados`.

### `TradingEntry`

Una fila del export:

- `userId` (plugin `userScoped`) e `importId` (la importación que la **trajo por primera vez**).
- `cuenta`: `fund | wealth | spot | perp_usdt | standard | perp_coin`.
- `fecha`: `Date` en UTC, convertida desde la zona del encabezado.
- `orden`: posición cronológica dentro de su cuenta. Varias filas comparten el segundo (una liquidación y su
  comisión, o un retiro y la transferencia que lo fondea), y **el orden del archivo no siempre es el real**:
  en el export real hay grupos del mismo segundo donde la fila más nueva del archivo no es la del saldo final.
  Dentro de cada grupo del mismo segundo se ordena **siguiendo la cadena de saldos** (saldo anterior + monto =
  saldo de la fila), con el saldo previo al grupo como punto de partida. Si la cadena no alcanza para decidir
  (saldos vacíos o empates), se usa el orden inverso del archivo (decisión mía).
- `tipo` y `detalle`: el `type` y el `Details` tal cual vienen.
- `monto`, `saldo` (`null` si viene vacío), `activo`, `simbolo` (`null` si viene vacío).
- `categoria`: la de la tabla de arriba, calculada al importar.
- `fingerprint`: hash de cuenta + **instante en UTC** + tipo + detalle + monto + saldo + activo + símbolo +
  **número de aparición** entre filas idénticas del mismo archivo. Índice único `(userId, fingerprint)`. Va el
  instante y no la hora escrita para que un export con otra zona en el encabezado no duplique todo.

El número de aparición es porque el export trae filas idénticas legítimas (mismo segundo, mismo monto, mismo
saldo). Sin él, la segunda se descartaría como repetida; con él, subir dos veces el mismo export da los mismos
fingerprints (decisión mía).

## Importación

- **Una importación es un export entero** (decisión mía). Si se subieran los CSV de a uno, el resultado
  podría salir con una cuenta faltante, y la plata que falta aparecería como una barra de copy enorme. Por
  eso se acepta:
  - el **`.zip`** tal como lo baja el exchange, o
  - **varios `.csv` elegidos juntos** (la carpeta descomprimida), que se guardan como una sola importación.
- Una importación sin `Fund_Account` o sin los futuros perpetuos USDT-M da 422 con «Falta {archivo}: subí el
  export completo (el zip o todos los CSV juntos)». Las cuentas vacías (solo encabezado) cuentan como
  presentes.
- **Una sola cuenta del exchange** (decisión del usuario). El `uid` sale de la columna `UID` de `Fund_Account`
  (o de `Wealth_Account` si Fund viene vacío); los CSV de futuros y spot no lo traen, y el nombre de la carpeta
  se pierde al subir CSV sueltos. La primera importación fija el `uid` del usuario. Una importación con otro
  `uid` da 422 con «Este export es de otra cuenta del exchange: Ledgerly guarda una sola cuenta por usuario».
  Si el export no trae ningún `UID` (Fund y Wealth vacíos), se acepta sin chequear.
- `POST /api/import` acepta además **`.csv`** (`text/csv`) y **`.zip`** (`application/zip`). Para los CSV, el
  middleware de subida acepta **varios archivos** en el mismo request (hasta 10, cada uno ≤ `MAX_UPLOAD_BYTES`);
  PDF e imágenes siguen siendo de a uno. El mensaje de rechazo pasa a «Sólo se aceptan PDF, imágenes (PNG,
  JPG, HEIC), CSV o ZIP».
- **Zip**: se abre en memoria con **`fflate`** (`unzipSync`), chica y sin dependencias (decisión mía). Se
  procesan los `.csv` que tenga, incluso dentro de una carpeta. Si ninguno se reconoce → 422.
- **CSV**: lector propio RFC 4180 en el dominio, con BOM, comillas, comillas dobles y saltos de línea dentro de
  comillas, y spec al lado (decisión mía: son 30 líneas y evitan una dependencia).
- **Zona horaria**: la del encabezado (`Time(<zona IANA>)`), convertida con `Intl`. Si falta o no es válida →
  422.
- Se insertan las filas nuevas; las repetidas (mismo fingerprint) se cuentan y se saltean.
- **Respuesta** (nuevo miembro de `importResultUnionSchema`):
  `{ kind: "trading", status, nuevos, repetidos, ignorados, cuentas: string[], desde, hasta }`.
  `status` es `"duplicate"` si `nuevos` es 0 y `"imported"` si no (200 / 201, como el resto).
- **Archivos importados**: `importedFileKindSchema` suma `"trading"`. La fila dice «Trading · N movimientos» con
  el rango de fechas. **Borrarla borra las filas que trajo esa importación** (`importId`). Si un export
  posterior se superponía, esas filas no vuelven hasta que se reimporte (decisión mía; alcanza para este uso).
- **Cliente**: `FileDropzone` acepta `.csv` y `.zip`, y permite elegir o arrastrar **varios `.csv` juntos**,
  que se mandan en un solo request. Elegir varios archivos que no son CSV sigue dando el error de hoy. El
  mensaje de resultado dice «Trading: N movimientos nuevos (M ya estaban)» y lleva a la solapa Trading.

## Cálculo

Servidor, dominio puro con spec, sobre las filas `USDT` del usuario.

**Período**: el filtro global de año, igual que Inversiones: del 1 de enero del primer año elegido al 31 de
diciembre del último, con `hasta` recortado a hoy. «Todos» va desde la primera fila hasta hoy. Los bordes de
día y año van en **hora de Argentina** (`America/Argentina/Buenos_Aires`, decisión mía: el export viene en hora
de China y sin convertir una operación de la noche caería en otro día).

**Saldos**: el saldo de una cuenta en un instante es el `saldo` de su última fila con `fecha ≤ instante`
(desempate por `orden`), o 0 si no tiene filas antes. Se suman las cuentas.

- **Inicio** = saldo justo antes de `desde`.
- **Queda** = saldo al final de `hasta`.
- **Pusiste** = suma de depósitos del período.
- **Sacaste** = suma de retiros del período (en positivo).
- **Resultado** = sacaste + queda − pusiste − inicio.

**Componentes del resultado** (filas del período):

| Componente | Cómo |
| --- | --- |
| Trades ganados | suma de trades cierre con monto > 0 |
| Trades perdidos | suma de trades cierre con monto ≤ 0 |
| Liquidaciones | suma de trades liquidados |
| Comisiones | suma de comisiones |
| Funding | suma de funding |
| Regalos del exchange | suma de regalos |
| **Copy trading (sin detalle)** | **resultado − la suma de todo lo anterior** |

El copy se calcula como **lo que falta para cerrar la cuenta**, porque el export no trae sus operaciones ni el
saldo de su subcuenta. Supone que la subcuenta del copy está en 0 al principio y al final del período (el
usuario confirmó que hoy lo está). Con eso la cascada siempre suma exacto al resultado. Si hay filas
desconocidas en el período, sus montos también caen ahí: `avisos.desconocidos` las cuenta y la página lo dice.

**Trades**: cada fila de categoría trade es un trade (decisión mía: si una posición se cerró en partes, cada
parte cuenta como un trade). Esto incluye los cierres chicos que aparecen junto a una posición bonus (un
`Realized PnL` al lado de un `Bonus Profit`): el usuario pidió que cada trade sea un trade, y no hay una regla
confiable para separarlos (decisión mía). Solo el `Bonus Profit` va a regalos.

- `estado`: `liquidado` si es una liquidación; si no, `ganado` si el monto es > 0 y `perdido` si es ≤ 0.
- `lado`: `long` o `short` según el `detalle` (`Close Long`, `Long Liquidation`, `Sell Short`…), o `null` si no
  se puede saber.
- **Ganados** = cantidad de `ganado`. **Ganancia promedio** = suma de ganados / cantidad. **Pérdida promedio** =
  suma de perdidos y liquidados / su cantidad. `null` si no hay ninguno.
- **Peor trade**: el de menor monto.

**Por moneda**: por símbolo, trades, ganados, resultado de los trades, costos (comisiones + funding) y total.
Ordenada por total, de peor a mejor. Las filas sin símbolo (regalos) no entran.

## API

- `GET /api/trading?year=…` (mismo parámetro y `parseYears` que el resto) → `TradingDTO`. **204** si el usuario
  no tiene ninguna fila de trading.

`TradingDTO` (forma orientativa; el builder la puede ajustar):

```ts
{
  desde: string; hasta: string;
  inicio: number; pusiste: number; sacaste: number; queda: number; resultado: number;
  componentes: {
    copy: number; ganados: number; perdidos: number; liquidaciones: number;
    comisiones: number; funding: number; regalos: number;
  };
  trades: {
    total: number; ganados: number;
    gananciaPromedio: number | null; perdidaPromedio: number | null;
    peor: TradeDTO | null;
    lista: TradeDTO[];            // del período, del más nuevo al más viejo
  };
  porMoneda: Array<{ moneda: string; trades: number; ganados: number; resultadoTrades: number; costos: number; total: number }>;
  avisos: { desconocidos: number };
}

TradeDTO = {
  id: string; fecha: string;     // YYYY-MM-DD en hora de Argentina
  moneda: string; lado: "long" | "short" | null;
  estado: "ganado" | "perdido" | "liquidado"; resultado: number;
}
```

## Página

- **Ruta** `/trading`, solapa nueva de la sección Patrimonio **entre Inversiones y Contexto** (`navItems.ts`),
  con un ícono de velas (`CandlestickChartOutlined` o similar).
- **Encabezado**: una línea corta («Si el trading te da o te saca plata, con lo que importaste del exchange.») y
  `FiltersBar` solo con `year`. El filtro de moneda no aplica: todo va en USDT y la página lo dice.
- **Veredicto** (tarjeta): «En {período} el trading te **sacó** X USDT» en rojo, o «te **dio** X USDT» en verde,
  o «quedaste igual». Debajo: «Pusiste X · Sacaste Y · Queda Z en el exchange», más «Empezaste con W» cuando el
  inicio no es 0. El período se escribe «2026», «2025 y 2026» o «en total».
- **Indicadores** (4, `Kpi` / `KpiGrid`): Trades · Ganados («G de N» con el %) · Ganancia promedio · Pérdida
  promedio. `—` cuando no aplica.
- **Puente** (`ChartCard` «De dónde salió el resultado»): barras en este orden, **omitiendo las que dan 0**:
  Copy trading (sin detalle) · Trades ganados · Trades perdidos · Liquidaciones · Comisiones · Funding · Regalos
  del exchange · **Resultado**. Las etiquetas de trades llevan la cantidad («9 trades ganados»). La barra del
  copy se distingue (translúcida o con borde punteado) para decir que no tiene detalle. Mismo patrón nivo que
  `InvestmentBridgeChart`.
- **Aviso** (decisión mía): aparece solo si el peor trade perdió más que la suma de todos los ganados. «Ganaste
  G de N trades, pero el peor ({moneda}, {fecha}, {monto}) borró K veces lo que sumaron los G ganados.» K con un
  decimal.
- **Por moneda**: tabla Moneda · Trades · Ganados · Resultado trades · Comisiones + funding · Total. En el
  celular, tarjetas.
- **Trades**: los 8 más nuevos (fecha, «BTC long», chip ganado / perdido / liquidado, resultado) y un «Ver los N
  trades» que muestra el resto. En el celular, tarjetas. Debajo, la aclaración del copy: «El copy trading suma
  en el resultado pero no aparece acá: el export no trae cada operación del copy.»
- **Nota al pie**: «Montos en USDT. El copy trading se calcula como lo que falta para cerrar la cuenta: si
  todavía tenés plata en el copy, el resultado real es mejor. "Queda" es el saldo de las cuentas del export, sin
  posiciones abiertas.» Si `avisos.desconocidos > 0`, se agrega: «Hay N movimientos que no reconozco; su monto
  quedó dentro del copy trading.»
- **Vacío** (204): «Todavía no importaste movimientos de trading. Subí el export del exchange (el zip o todos
  los CSV juntos) en Importar.», con link a Importar.
- **Período sin filas** (hay datos en otros años): «Sin movimientos de trading en {período}.»
- **Cargando y error**: returns tempranos, como Inversiones.

## Capas (convenciones del repo)

- **Dominio, sin React**, con spec al lado:
  - servidor: lector de CSV, reconocimiento de cuenta, clasificación de filas, fingerprint y el cálculo del
    período (saldos, resultado, componentes, trades y por moneda).
  - cliente: `client/src/trading.ts`, con el texto del veredicto y del período, los pasos del puente a partir de
    `componentes`, la etiqueta y el color de cada estado de trade (`Map`), el lado, el texto del aviso y cuándo
    mostrarlo.
- **Hooks**: `useTrading(years)` en `api/hooks.ts` y la lógica de la página en `useTradingPage`.
- **Componentes** solo con JSX, estado de UI y eventos: `TradingPage`, `TradingVerdictCard`,
  `TradingKpiCards`, `TradingBridgeChart`, `TradingInsight`, `TradingByCoin` (tabla y tarjetas) y
  `TradingTradesList` (tabla y tarjetas).

## Pruebas

- **Fixtures sintéticos**: CSV chicos con montos inventados. **Nada del export real va al repo** (montos,
  fechas, UID ni direcciones). `examples/` ya está en `.gitignore`.
- **Servidor**:
  - lector CSV: BOM, comillas, comillas dobles, salto de línea dentro de comillas y filas vacías;
  - reconocimiento de las seis cuentas, CSV desconocido y zona horaria inválida;
  - conversión de zona, incluido un movimiento de la noche que en Argentina cae en otro día y otro año;
  - clasificación (todos los `type` de la tabla, más uno desconocido) y exclusión de `VST`;
  - fingerprint con filas idénticas, y reimportar el mismo archivo da `duplicate`;
  - saldos con desempate por `orden`, resultado con y sin inicio, y que la cascada suma exacto al resultado;
  - trades (estados, lado y promedios con y sin perdidos) y por moneda;
  - rutas: zip, varios CSV juntos, export incompleto (422), export de otra cuenta (422), 204, aislamiento
    entre usuarios y borrar una importación.
- **Cliente**: spec de `trading.ts` (veredicto dio / sacó / igual, período, pasos sin ceros, aviso sí y no) y
  test de la página (vacío, período sin filas y lista con «Ver los N»).
- **Prueba final con el export real**: importarlo en un servidor local temporal (no el del puerto 4100) y
  comparar el veredicto, el puente y la tabla por moneda con los números del mockup. El mockup dejó afuera un
  cierre chico de febrero (el de la posición bonus): con la regla de arriba hay **un trade más** (un perdido
  más, en BTC) y los montos no cambian de forma visible.
- **Orden dentro del mismo segundo**: un test con un grupo donde el orden del archivo contradice la cadena de
  saldos.

## Queda en manos del builder

- La forma exacta de `TradingDTO` y los nombres de los módulos del servidor.
- Si la lista de trades usa `DataGrid` o una tabla simple, y cómo se ven el puente y la lista en el celular.
- El ícono de la solapa y el estilo exacto de la barra del copy (dentro de `palette.ts`).
- Cómo se parten los cambios en commits (servidor primero parece natural).
