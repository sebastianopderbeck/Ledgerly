# Historial propio de precios — diseño

Fecha: 2026-12-18. Estado: aprobado.

## Objetivo

Algunos CEDEARs aparecen en el selector de instrumentos pero no se pueden cargar: el formulario dice «Ese
instrumento no tiene precios para esa fecha». Pasa porque data912 los cotiza en vivo pero no tiene su historial
(`/historical/cedears/{ticker}` responde `{"Error": "Nahh no tengo ese ticker loko"}`). En una muestra de 15
CEDEARs conocidos faltan 6: TSM, PLTR, ASML, NU, ARM y SMCI. data912 no tiene otro endpoint de historial.

El usuario quiere poder cargar esos instrumentos y que se valúen solos como el resto. Para eso Ledgerly **guarda
su propio historial**: todos los días anota el precio en vivo de los tickers que el usuario tiene y que data912 no
cubre, y lo usa donde hoy usa el historial de data912.

## Punto de partida

- El selector sale de las listas en vivo (`/live/arg_cedears`, etc.); el precio de una fecha y las valuaciones
  salen solo del historial (`fetchInstrumentHistory` → `closeOn`, cierre `≤ fecha` a 7 días o menos).
- `GET /instruments/:fuente/:ticker/price` responde 404 sin historial y el formulario bloquea el guardado
  (`useManualAssetForm`, `useInvestmentMovementForm`).
- Las valuaciones se regeneran **enteras** (`instrumentValuations` reemplaza la lista) en tres momentos:
  - alta, movimientos y `cantidadInicial`: `live: false`;
  - cron `GET /api/cron/macro`, todos los días a las 10:00 UTC (7:00 de Argentina): `live: false`;
  - botón «Actualizar datos» (`refreshMacroData`): `live: true`, el precio en vivo vale para `hoy`.
- BYMA opera de 11:00 a 17:00 (hora de Argentina). Antes de la apertura, el precio `c` de la lista en vivo es el
  último del día hábil anterior, o sea su cierre.

## No objetivos

- **Reconstruir el pasado** (decisión del usuario): un ticker sin historial en data912 tiene precios desde el
  primer día que Ledgerly lo guarda. Una fecha anterior sigue respondiendo 404 y el formulario no deja usarla.
- Guardar precios de tickers que nadie tiene, o de toda la lista en vivo (enfoque 2, descartado).
- Cripto: Binance tiene historial completo de todos sus pares.
- Mostrar en la pantalla qué instrumentos se valúan con historial propio.
- Borrar precios viejos: son pocos (una fila por ticker por día hábil).
- **Cambios de ratio de un CEDEAR con historial propio** (decisión mía). El historial de data912 viene ajustado
  hacia atrás; los cierres propios no. Si cambia el ratio, corregir las cantidades arregla las valuaciones
  posteriores pero deja mal las anteriores (precio viejo × cantidad nueva), con un error del orden del factor.
  Es raro y no hay detector: si pasa, se corrige con un script único que reescala los cierres propios de ese
  ticker anteriores al cambio.

## Anti-objetivos

- Que un instrumento con historial en data912 cambie de valor, de fechas o de comportamiento por este cambio.
- Que aparezca un valor en una fecha anterior a la primera captura.

Riesgo aceptado (decisión mía): un precio de mitad de rueda queda guardado como cierre de su día si la captura
siguiente no llega antes de las 11:00 del día hábil siguiente. Pasa si el cron de las 7:00 no corre o data912 no
responde a esa hora. El error se limita a las valuaciones de esa fecha, y suele ser de pocos puntos porcentuales.
Marcar las capturas parciales para descartarlas agrega un campo y reglas que no compensan.

## Decisiones tomadas

Las de la conversación:

- **Seguir desde que se cargan.** No hace falta una segunda fuente para el pasado.
- **Enfoque 1:** guardar solo los tickers que el usuario tiene y que data912 no cubre.

Las mías, marcadas como «decisión mía» en cada sección. Las principales:

- La fecha del precio capturado es el último día hábil cuya rueda ya abrió (fin de semana → viernes).
- La captura ocurre en toda regeneración, también en las que hoy usan `live: false`.
- La ruta de precio usa el precio en vivo sin guardarlo; solo la regeneración escribe.

## Enfoques considerados

1. **Guardar solo los tickers que el usuario tiene sin historial en data912** (elegido). Una colección nueva de
   cierres propios. La regeneración, cuando data912 no trae historial de un ticker, guarda su precio en vivo y lo
   suma a los cierres. Guarda muy poco y no toca los instrumentos que hoy funcionan. Un ticker empieza a tener
   historia recién cuando se carga.
2. **Guardar todos los tickers de las listas en vivo todos los días.** Permitiría cargar cualquier ticker con
   fecha pasada desde que arranca la captura, a cambio de unas 400 mil filas por año casi sin uso y más escritura
   en cada cron. El usuario no necesita el pasado.
3. **Sin tabla de precios: no pisar las valuaciones viejas que no se pueden recalcular.** Descartado: al corregir
   o borrar un movimiento pasado, esas valuaciones quedan con la tenencia anterior y muestran valores incorrectos.

## Diseño

### Cierres propios

Colección nueva `InstrumentClose`: `{ fuente, ticker, fecha, cierre }`, índice único `(fuente, ticker, fecha)`.
Es global, como `MacroSeries` (sin `userId`): es un dato de mercado, lo comparten todos los usuarios que tengan ese
ticker. `cierre` va en la moneda y la unidad nativas de la fuente, igual que `DailyClose` (ARS por CEDEAR o
acción, ARS cada 100 nominales para bonos). Solo fuentes de BYMA (`bonos`, `acciones`, `cedears`).

### Fecha de un precio en vivo (decisión mía)

Una función pura toma el instante de la captura y devuelve la fecha del cierre que representa, en hora de
Argentina: **el último día hábil (lunes a viernes) cuya rueda ya abrió**.

- De lunes a viernes desde las **11:00** (apertura de BYMA): **ese día**. Durante la rueda es un precio parcial;
  después de las 17:00 es el cierre.
- De lunes a viernes antes de las 11:00: el **día hábil anterior** (el lunes a la mañana, el viernes).
- Sábado y domingo, a cualquier hora: el **viernes**.

Así una compra del viernes se puede cargar con su fecha real durante el fin de semana y hasta el lunes a las
10:59.

Una captura con la misma `(fuente, ticker, fecha)` **pisa** la anterior (upsert). Todas las capturas de una fecha
D ocurren entre D a las 11:00 y las 10:59 del día hábil siguiente, así que la última siempre es la más cercana al
cierre: el precio parcial que guarda el alta o el botón durante la rueda lo reemplaza el cron de las 7:00 del día
siguiente con el cierre final. Los crons del sábado y del domingo vuelven a escribir el cierre del viernes, con el
mismo valor.

**Feriados** (decisión mía): no hay calendario de feriados. Un feriado de lunes a viernes se trata como día hábil:
desde las 11:00 la captura queda con la fecha del feriado y el precio del último cierre. Para `closeOn` no molesta.
La limitación: si alguien compra el día hábil anterior y recién lo carga el feriado después de las 11:00, la ruta
no encuentra precio para esa fecha (404) y tiene que cargarlo con la fecha del feriado.

`hoy` sigue siendo la fecha UTC de siempre; no se toca.

### Regeneración (`server/src/import/refreshInstruments.ts`)

`createRegenerationContext` recibe además el instante actual (el cron pasa `deps.now()`; el resto, `new Date()`).
El historial de un activo de BYMA pasa a ser:

1. Bajar el historial de data912, como hoy.
2. Si viene vacío: tomar el precio del ticker en la lista en vivo de su fuente (la misma que ya se memoiza por
   corrida). Si está y es válido (`> 0`), guardarlo como cierre propio con la fecha de la regla anterior. **Esto
   pasa aunque `live` sea `false`** (decisión mía): sin captura en el alta, un instrumento recién comprado
   quedaría «pendiente» hasta el día siguiente. `live` sigue significando lo mismo para el resto (usar el precio en
   vivo para `hoy`).
3. Leer los cierres propios del ticker y unirlos al historial de data912. **En la misma fecha gana data912**
   (decisión mía): si data912 suma el ticker más adelante, sus cierres reemplazan a los propios y los días
   anteriores siguen cubiertos por los propios.

**Si los cierres propios no cubren el `desde` del activo, no se usan** (decisión mía, tomada en la revisión). data912
responde «no tengo ese ticker» con un 200 que no se distingue de una falla pasajera. Sin esta regla, un activo que
data912 sí cubre (por ejemplo GGAL con meses de historia) perdería todas sus valuaciones y quedaría con un solo
punto. Con la regla, cuando el historial viene vacío y entre cierres propios y captura no hay precio para el
`desde` (`closeOn`), se devuelven cero cierres y no se guarda la captura. Es lo mismo que pasaba antes: no se pisan
las valuaciones y el activo queda `pendiente` si se pide. Un instrumento nuevo sin historial no se ve afectado,
porque se captura su precio al darlo de alta. El único caso raro: si la captura del alta falla y la lista en vivo
no responde hasta pasadas las 11:00 del día hábil siguiente, el activo queda pendiente y hay que darlo de alta de
nuevo.

Todo se memoiza por ticker dentro de una corrida: una lectura, como mucho una captura. Si falla la lista en vivo,
no se captura y se sigue con lo que haya (como hoy `livePrice` devuelve `null`). Si no queda ningún cierre, la
regeneración no genera valuaciones y aplica la regla que ya existe (`pendiente` cuando se pide).

Cripto no cambia.

### Precio de una fecha (`GET /instruments/:fuente/:ticker/price`)

Mismo armado de cierres que la regeneración, **pero sin escribir** (decisión mía): un GET no guarda nada y así
tampoco se guardan los tickers que el usuario solo miró en el formulario. Si data912 viene vacío, el precio en
vivo se suma a la lista como un cierre más, con la fecha de la regla, solo para esa respuesta. Después sigue
igual: `closeOn(cierres, fecha)`, 404 si no hay, conversión por MEP.

Resultado para un ticker sin historial: la fecha de hoy (y las de días ya capturados) responden 200; una fecha
anterior a la primera captura sigue en 404. Si la lista en vivo no responde, 503 como cualquier caída de la fuente.

El texto del formulario dice «cierre del DD/MM» también cuando el precio es parcial del día (decisión mía: no se
cambia el cliente).

## Pruebas

- Función de la fecha de captura: 10:59 y 11:00 de Argentina un día de semana, lunes antes de las 11:00
  (viernes), sábado y domingo (viernes), cruce de medianoche UTC (21:00–23:59 de Argentina).
- Unión de cierres: data912 gana en la misma fecha; los propios cubren las fechas que data912 no tiene.
- Regeneración:
  - ticker sin historial: guarda el precio en vivo y valúa con él, también con `live: false`;
  - una segunda captura de la misma fecha pisa la primera;
  - ticker con historial: no captura ni escribe nada;
  - lista en vivo caída: no captura, y sin cierres queda pendiente si se pide;
  - el cron pasa su `now()` al contexto.
- Ruta de precio:
  - ticker sin historial con fecha de hoy: 200 con el precio en vivo y sin escribir en la base;
  - fecha con cierre propio guardado: 200;
  - fecha anterior a la primera captura: 404;
  - lista en vivo caída: 503.

## Queda para quien lo construya

Nombres de módulos y funciones, dónde vive la regla de la fecha (junto a `zonedTime.ts` o en `fx/`), y cómo se
comparte el armado de cierres entre la ruta y la regeneración.
