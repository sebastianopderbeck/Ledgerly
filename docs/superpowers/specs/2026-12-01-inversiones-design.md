# Inversiones — diseño

Fecha: 2026-12-01
Estado: aprobado.

Mockup elegido: opción **A · El puente del año**, en
`.superpowers/brainstorm/18229-1796140115/content/inversiones-layouts.html` (árbol principal, fuera de git).

## Objetivo

Una solapa nueva, **Inversiones**, dentro de la sección Patrimonio, que responda de un vistazo **cómo vengo en el
año con lo que invierto** (bonos, acciones y cripto):

- con cuánto empecé el año,
- cuánto puse (aportes menos retiros),
- cuánto ganó o perdió el mercado,
- cuánto tengo hoy,

y al lado **de dónde salió la plata para invertir**: los ingresos del año menos el gasto de las tarjetas de
crédito, el crédito hipotecario y el resto de los gastos fijos, y qué parte de lo que quedó libre terminó
invertida.

La pregunta de fondo es separar **lo que puse** de **lo que rindió**. Por eso los aportes se anotan, no se
deducen del flujo.

## No objetivos

- Instrumentos sueltos (AL30, GGAL, BTC) con cantidades y precios automáticos. Se anota el valor de cada
  inversión a mano, cuando el usuario lo mira en el broker o el exchange.
- Rendimiento ponderado por tiempo (TWR, TIR). Se usa un rendimiento simple (ver Cálculo).
- Cuentas o brokers como concepto propio. Si el usuario quiere separar dos exchanges, carga dos inversiones de
  la misma clase.
- Cambiar cómo Patrimonio valúa sus activos (sigue con el dólar oficial).

## Anti-objetivos

- Que un aporte aparezca como ganancia. Si la cuenta no cierra (por ejemplo, hay aportes posteriores al último
  valor anotado), la página lo avisa en vez de mostrar un rendimiento inflado.
- Que la página exija cargar cosas que la app ya sabe: ingresos, tarjetas e hipoteca salen de Flujo.

## Decisiones tomadas

Las de la conversación:

- **Layout A, «El puente del año»** (ver mockup): cuatro KPIs, el gráfico del puente, la tarjeta «De dónde salió
  la plata para invertir» y la tabla por clase.
- **Los aportes se anotan, por clase.** Lo que quedó libre en Flujo se muestra al lado solo como referencia
  («invertiste el 83 % de lo que te quedó libre»).
- **Cada inversión en su moneda** (por ejemplo, bonos en pesos y cripto en dólares). La conversión usa el
  **dólar MEP** de cada fecha. El puente se puede ver en pesos y en dólares.
- **Enfoque 1: se amplían los activos manuales de Patrimonio** en vez de crear una entidad aparte. Un activo de
  tipo `inversion` suma una **clase** (bonos, acciones, cripto) y una lista de **movimientos** (aportes y
  retiros). Los valores son las valuaciones por fecha que el activo ya tiene.
- **Flujo cuenta solo los meses completos.** Los que tienen algo sin importar quedan afuera y se nombran.

Las mías están marcadas como «decisión mía» en cada sección.

## Enfoques considerados

| Enfoque | Qué es | A favor | En contra |
| --- | --- | --- | --- |
| **1. Ampliar `ManualAsset`** (elegido) | `clase` + `movimientos` en los activos de tipo `inversion` | Valuaciones por fecha, moneda, editor y suma en Patrimonio ya existen | El editor de activos crece; el modelo suma campos que solo valen para inversiones |
| 2. Entidad `Investment` aparte | Cartera por clase con su endpoint y su fuente en Patrimonio | Prolija y fácil de extender a instrumentos con precio automático | Duplica valuación y conversión; Patrimonio suma una fuente más |
| 3. Todo en el navegador | Combinar Flujo y Patrimonio en el cliente | Sin cambios de servidor | El MEP por fecha y su caché viven en el servidor; los cálculos de Flujo y Patrimonio se arman allá |

Se eligió el 1 porque casi todo lo necesario ya funciona; lo nuevo es la clase, los movimientos y el cálculo del
puente. Si algún día se quieren instrumentos con precio automático, ese es el momento del 2.

## Cómo queda hoy (punto de partida)

- `ManualAsset` (`server/src/db/models.ts`): `nombre`, `tipo` (`cuenta`, `ahorro`, `plazo_fijo`, `inversion`,
  `inmueble`, `otro`), `moneda` (`ARS`/`USD`), `valuaciones: [{ fecha, monto }]`. CRUD en
  `server/src/http/routes/netWorth.ts` (`/api/net-worth/assets`), DTOs en `shared/src/dtos.ts`
  (`manualAssetDtoSchema`, `manualAssetCreateSchema`, `manualAssetUpdateSchema`, ambos `.strict()`).
- Patrimonio (`server/src/stats/netWorth.ts`) toma la última valuación ≤ fecha de corte de cada activo y la
  convierte con el dólar oficial (`usd_oficial` en `MacroSeriesModel`).
- Flujo (`server/src/stats/cashFlow.ts`, `GET /api/cash-flow`) da por mes: `ingreso`, `tarjetas`, `hipoteca`,
  `auto`, `servicios`, `suscripciones`, `egresos`, `margen` y `estado` (`completo`, `incompleto`, `en_curso`,
  `proyectado`). El cliente lo usa con `useCashFlow` y `client/src/cashFlow.ts` (`closedMonths`, etc.).
- Las series macro (`usd_oficial`, `uva`, `tasa30`, `rem_12m`) se bajan de argentinadatos en
  `server/src/fx/macroSources.ts` y se guardan con `backfillMacro.ts` / `refreshMacroData.ts`. **No hay cron**:
  solo se actualizan con el botón de actualizar datos (`POST /api/macro/refresh`) o por línea de comandos.
  Patrimonio compensa pidiendo el oficial en vivo (`fetchOficialRate`) cuando la serie no tiene el día. La misma
  API sirve el MEP en `/v1/cotizaciones/dolares/bolsa` y `/bolsa/AAAA/MM/DD` (verificado).
- Filtros globales: `year` (uno, varios o todos) y `currency` (`ARS`/`USD`), en la URL (`globalFilters.ts`).
- En la base real hoy no hay activos de tipo `inversion` (solo un inmueble): no hay datos para migrar. La app es
  multiusuario, así que el modelo igual tiene que tolerar inversiones viejas sin clase.

## Modelo de datos

### `ManualAsset`

Se agregan dos campos:

- `clase`: `"bonos" | "acciones" | "cripto" | null`, por defecto `null`. **Obligatoria al crear o editar un
  activo de tipo `inversion`**; para los otros tipos va siempre `null`.
- `movimientos`: lista de `{ id, fecha, tipo: "aporte" | "retiro", monto }`, por defecto vacía. `monto > 0`, en
  la moneda del activo; el signo lo da `tipo`. `fecha` ISO (`YYYY-MM-DD`), no futura. Varios movimientos pueden
  compartir fecha, por eso llevan `id` (el `_id` del subdocumento).

Solo los activos de tipo `inversion` aceptan movimientos.

Un activo `inversion` viejo, sin clase, se agrupa como **«Otras»** en la tabla por clase y el editor pide
completarle la clase la próxima vez que se edite.

### Serie MEP

Nueva serie macro `usd_mep` (precio de venta de `dolares/bolsa`), desde `MACRO_START`, que se baja y se
actualiza junto con `usd_oficial` (mismo `fetch…Series`, `backfillMacro`, `refreshMacroData` y el enum de
`serie` en `MacroSeriesModel`).

Como la serie solo se refresca con el botón, **el MEP de una fecha se resuelve así** (decisión mía):

1. el último punto de la serie con `fecha ≤ día`, si está a 3 días o menos de ese día;
2. si no, `fetchMepRate(día)` en vivo (igual que `fetchOficialRate`, con su retroceso de hasta 7 días), con la
   caché de `createRateResolver` durante el request;
3. si tampoco hay, 503 con un mensaje como el de Patrimonio («No hay cotización del dólar MEP…»).

Así las fechas anteriores a `MACRO_START` y los días que la serie todavía no tiene también se convierten. La
nota al pie muestra la fecha del MEP usado para «hoy».

### Shared

- `investmentClassSchema = z.enum(["bonos", "acciones", "cripto"])` y sus etiquetas (`Bonos`, `Acciones`,
  `Cripto`).
- `investmentMovementSchema` (`fecha`, `tipo`, `monto`) y su DTO con `id`.
- `manualAssetDtoSchema` suma `clase` (nullable) y `movimientos`.
- `manualAssetCreateSchema` y `manualAssetUpdateSchema` suman `clase` opcional, con la regla «obligatoria si el
  tipo es `inversion`».
- `investmentsDtoSchema` (ver API).

## API

Todo bajo `/api/net-worth`, junto al CRUD de activos que ya existe:

- `POST /assets/:id/movements` → agrega un movimiento. 400 si el activo no es `inversion`, si el monto no es
  positivo o si la fecha es futura. Devuelve el activo.
- `DELETE /assets/:id/movements/:movementId` → borra un movimiento. Devuelve el activo.
- Editar un movimiento = borrarlo y volver a agregarlo (alcanza para este volumen).
- `GET /investments?desde=YYYY-MM-DD&hasta=YYYY-MM-DD` → el puente del período (ver Cálculo). 204 si no hay
  ninguna inversión.

`InvestmentsDTO` (forma orientativa; el builder la puede ajustar):

```ts
{
  desde: string; hasta: string;
  mepDesde: { fecha: string; valor: number } | null;
  mepHasta: { fecha: string; valor: number };
  total: InvestmentBridge;
  clases: Array<InvestmentBridge & { clase: InvestmentClass | null }>;
}

InvestmentBridge = {
  inicio: Money; inicioFecha: string | null;
  aportes: Money; retiros: Money; aporteNeto: Money;
  hoy: Money; hoyFecha: string | null;
  ganancia: Money; rendimiento: { ars: number | null; usd: number | null };
  sinValuar: Money;
  aportesPorMes: Array<{ mes: string; ars: number }>;
  avisos: InvestmentWarning[];
}

Money = { ars: number; usd: number }
```

- `sinValuar`: aporte neto de los movimientos posteriores al último valor anotado (ver Cálculo). Quedan fuera
  del puente y se muestran aparte.
- `aportesPorMes`: aporte neto en pesos por mes (`YYYY-MM`) de los movimientos que entran al puente. Lo usa el
  cliente para comparar con lo libre de Flujo en los mismos meses.
- `avisos`, por clase: `aportes_sin_valor` (`sinValuar` distinto de cero) y `valor_viejo` (el último valor tiene
  más de 30 días respecto de `hasta`).

## Cálculo

Para cada activo `inversion` y un período `[desde, hasta]`:

Las valuaciones se leen como «valor al cierre de ese día».

- **Inicio** (decisión mía, para que un primer valor nunca cuente como ganancia):
  1. la última valuación con `fecha ≤ desde`;
  2. si no hay, la **primera valuación del período**, siempre que no haya movimientos con fecha anterior o igual
     a ella: es plata que ya estaba y se anotó tarde (por ejemplo, el valor «al 1 de enero» anotado el 5);
  3. si no, 0: la inversión arrancó en el período y su plata entró como aporte.

  La tabla muestra la fecha real del inicio («al 5 ene»).
- **Hoy**: la última valuación con `fecha ≤ hasta`.
- **Movimientos del puente**: los que tienen `fecha` posterior a la del inicio (o `≥ desde` si el inicio es 0)
  y **`≤ hoyFecha`**. Así el puente siempre cierra contra el último valor anotado.
- **Movimientos sin valuar** (decisión mía): los posteriores a `hoyFecha` y `≤ hasta` no entran al puente (si
  entraran, un aporte recién anotado se vería como pérdida hasta anotar el valor). Se suman en `sinValuar` y la
  página los muestra aparte con el aviso `aportes_sin_valor`.
- **Conversión**: cada monto se pasa a la otra moneda con el MEP de **su propia fecha** (inicio con el de la
  valuación de inicio, hoy con el de la última valuación y cada movimiento con el de su día). Un activo en
  pesos tiene su valor en pesos tal cual; uno en dólares, igual.
- **Ganancia** (en cada moneda): `hoy − inicio − aportes + retiros`.
- **Rendimiento** (en cada moneda): `ganancia / (inicio + aportes − retiros)`; `null` si el denominador es ≤ 0.
  Es un rendimiento simple, no ponderado por tiempo, y la página lo dice así en una nota al pie.

La clase y el total suman los activos. En dólares la ganancia de un bono en pesos refleja la devaluación, que es
justamente lo que se quiere ver.

**Período** según el filtro global de año: del 1 de enero del primer año elegido al 31 de diciembre del último,
con `hasta` recortado a hoy. «Todos» va desde la primera fecha de cualquier inversión (valuación o movimiento)
hasta hoy.

## Flujo del período (cliente)

Sale de `useCashFlow`, sin endpoint nuevo. Se suman **solo los meses `completo`** dentro del período (decisión
del usuario). Flujo deja `margen` en `null` para los `incompleto` (y `ingreso` en `null` si falta el recibo), así
que esos meses quedan afuera de todas las líneas, no solo de lo libre:

| Línea | Campo de Flujo |
| --- | --- |
| Ingresos | `ingreso` |
| Tarjetas de crédito | `tarjetas` |
| Crédito hipotecario | `hipoteca` |
| Auto, servicios y suscripciones | `auto + servicios + suscripciones` |
| **Te quedó libre** | `margen` |

- **Invertiste X % de lo libre** = aportes netos de `aportesPorMes` en los **mismos meses** que suman lo libre,
  dividido lo libre (decisión mía: si no, aportes de diciembre se comparan contra un libre que llega hasta
  octubre).
- La barra de abajo parte lo libre en «a la cartera» (`aporteNeto.ars`) y «quedó en la cuenta o se gastó fuera
  de lo registrado» (el resto). Si se aportó más de lo libre, la barra se reemplaza por una línea: «Pusiste
  $ X más de lo que te quedó libre: salió de ahorros o de antes del período».
- Los meses que quedan afuera se nombran en una nota chica debajo de la tarjeta, con lo que les falta (los
  `faltantes` que ya trae Flujo): «Sin noviembre: falta el resumen de Visa». El mes en curso se nombra como «Sin
  diciembre: todavía no cerró».
- Si en el período no hay ningún mes completo, la tarjeta muestra solo esa nota y no calcula el porcentaje.

Flujo solo existe en pesos: con la moneda en USD, esta tarjeta sigue en pesos y lo aclara en el subtítulo.

## Página

- **Ruta** `/inversiones`, solapa nueva de la sección Patrimonio, entre Patrimonio y Contexto (`navItems.ts`),
  con ícono de tendencia (`ShowChartOutlined` o similar).
- **Encabezado**: introducción corta («Con cuánto empezaste, cuánto pusiste y cuánto rindió lo que invertís en
  bonos, acciones y cripto.») y los botones **Anotar aporte**, **Anotar valor** y **Agregar inversión**.
- **Filtros**: `FiltersBar` con `year` y `currency`.
- **KPIs** (4): Empezaste con · Pusiste en el período · Ganó el mercado (con el %; en pesos, comparado con el IPC
  acumulado de los meses publicados del período) · Tenés hoy. Cada uno con la otra moneda como subtítulo
  («≈ US$ …»), como Patrimonio. Ganancia en verde si es ≥ 0 y en rojo si es negativa.
- **Puente**: barras Inicio → +Aportes netos → ±Rendimiento → Hoy, en la moneda elegida (nivo, como el resto de
  los gráficos). Una pérdida baja en rojo.
- **De dónde salió la plata para invertir**: la tabla de Flujo de arriba más la barra.
- **Por tipo de activo**: tabla con Inicio · Pusiste · Hoy · Rendimiento (monto y %) por clase y el total; los
  avisos de cada clase como chip en la fila. En el celular la tabla pasa a tarjetas (`RecordCard`).
- **Nota al pie**: «Valuado con dólar MEP. Rendimiento simple: ganancia sobre lo que tenías más lo que pusiste.»
- **Vacío**: sin inversiones, un texto que invita a **Agregar inversión** («Anotá con cuánto empezaste el año en
  cada tipo y empezá a registrar tus aportes»).
- **Cargando y error**: con returns tempranos, como Patrimonio.

### Carga

- **Agregar inversión** (decisión mía): abre el `ManualAssetEditor` con el tipo `Inversiones` ya elegido, el
  campo nuevo **Clase** y una pregunta: **«¿Esta plata ya la tenías o la ponés ahora?»**
  - «Ya la tenía al empezar el año» → la valuación va con fecha 1 de enero del año elegido (editable).
  - «La pongo ahora» → la valuación va con fecha de hoy (editable) y se anota además un aporte por el mismo
    monto y la misma fecha.

  Con eso el cálculo de inicio de arriba cae siempre en el caso correcto.
- **Anotar aporte**: `ResponsiveSheet` con inversión (preelegida si hay una sola), Aporte/Retiro, fecha (hoy por
  defecto) y monto en la moneda de la inversión (la etiqueta muestra la moneda). Un campo opcional **«Valor de
  la inversión después del aporte»** anota también la valuación de ese día, para que el aporte no quede sin
  valuar.
- **Aportes sin valuar**: en la fila de la clase, un chip «+ $ X sin valuar» con acceso directo a Anotar valor;
  en el KPI «Pusiste», un subtítulo «+ $ X todavía sin valuar».
- **Anotar valor**: `ResponsiveSheet` con inversión, fecha (hoy) y valor. Usa el `PATCH` de valuación que ya
  existe.
- El `ManualAssetEditor`, para activos `inversion`, muestra también la lista de movimientos con su botón de
  borrar, igual que hoy muestra las valuaciones.

### Patrimonio

Sin cambios de cálculo: las inversiones siguen apareciendo como activos manuales valuados al oficial. El
`detalle` del ítem pasa de «Inversiones» a «Inversiones · Cripto». La diferencia con Inversiones (que usa MEP)
ronda el 2–3 % y se acepta.

## Capas (convenciones del repo)

- **Dominio, sin React**, con spec al lado:
  - servidor: `server/src/stats/investments.ts` (valuación de inicio y fin, movimientos del período,
    conversión, ganancia, rendimiento, avisos).
  - cliente: `client/src/investments.ts` (período desde la selección de años, resumen de Flujo del período,
    porcentaje invertido de lo libre, clase → etiqueta y color, textos de avisos).
- **Hooks**: `useInvestments(desde, hasta)` en `api/hooks.ts`, más mutaciones para movimientos; la lógica de las
  hojas de carga en hooks propios (`useInvestmentMovementForm`, etc.).
- **Componentes** solo con JSX, estado de UI y eventos: `InvestmentsPage`, `InvestmentKpiCards`,
  `InvestmentBridgeChart`, `InvestmentFundingCard`, `InvestmentClassTable` / `InvestmentClassCards`,
  `InvestmentMovementSheet`, `InvestmentValueSheet`.

## Queda en manos del builder

- La forma exacta de `InvestmentsDTO` y si la serie MEP también se manda al cliente.
- El color de cada clase (dentro de `palette.ts`) y el ícono de la solapa.
- Cómo se ve el puente en el celular (barras más angostas o horizontales).
- El orden de los cambios en commits y si va en una o dos ramas (servidor primero parece natural).
