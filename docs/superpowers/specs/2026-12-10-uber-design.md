# Viajes en Uber — diseño

Fecha: 2026-12-10
Estado: aprobado.

## Objetivo

Una página nueva, **Uber** (ruta `/uber`), para **controlar cuánto se gasta en Uber por mes**. Responde:
cuánto gasté este mes, si es más o menos que antes y en qué viajes se fue.

Es de solo lectura. Sale de los movimientos que ya llegaron con los resúmenes de la tarjeta. No se carga
ni se guarda nada.

## Punto de partida

- Por cada viaje tenemos **fecha, monto, tarjeta y el resumen** en que se cobra (`statementId`). No hay
  hora, origen ni destino.
- Los viajes llegan con el resumen. Un mes de calendario queda completo recién cuando se importa el
  resumen que cierra después de su último día. Hasta entonces faltan los viajes de fin de mes.
- Buscar «uber» como texto también trae comercios que solo contienen esas letras dentro de otra palabra
  (por ejemplo, «TUBERIAS»). Hay que reconocer la palabra Uber sola.
- Ya existen las piezas para el mes parcial: `lastClosedMonth` (servidor, lo usan Presupuestos),
  `completeMonthRange` en `client/src/statementCoverage.ts` (lo usa Gasto real) y `BudgetMonthPicker`
  (flechas de mes con el chip «Parcial» y su nota).

## Decisiones tomadas

Las de la conversación:

- **Vista C** de los mockups: indicadores arriba, barras por mes y la lista de viajes del mes elegido
  agrupada por el resumen en que se cobran. Con su versión para el celular.
- **El mes es el del viaje**, no el del resumen.
- **El mes incompleto se marca «Parcial»** y no se compara como si estuviera completo: la comparación es
  contra meses completos.
- **Sin tope.** Se compara contra el mes anterior y contra el promedio de los meses completos anteriores.
  Un tope mensual queda para más adelante.
- **Pesos tal cual**, sin ajustar por inflación.
- **Todo en el cliente** (enfoque 1): la página usa los endpoints que ya existen y la cuenta vive en un
  módulo de dominio con tests. No se toca el servidor ni `shared`.

Decisiones mías (a revisar):

- **Dónde va:** pestaña «Uber» en Gastos, después de Servicios y antes de Vencimientos, con el ícono
  `LocalTaxiOutlined`.
- **Qué es un viaje:** un movimiento en pesos, compra (`type: "purchase"`, `direction: "debit"`), cuyo
  `merchant` tiene la palabra `UBER` sola (`\bUBER\b`, sin distinguir mayúsculas). Los prefijos de
  procesadores de pago (`PAYU*`, `DLO*`) ya llegan quitados en `merchant`. Se excluyen los cargos de Uber
  que no son viajes, reconocidos por la palabra que sigue a `UBER`: `EATS` (comida), `ONE` (la membresía,
  que además ya cuenta en Suscripciones) y `CASH` (carga de saldo). Hoy no hay ninguno de los tres.
- **Devoluciones:** un crédito de Uber (`direction: "credit"`, misma regla de nombre y mismas exclusiones)
  resta del total del mes de su fecha y no cuenta como viaje. Hoy no hay ninguno.
- **Solo pesos.** Los viajes en dólares (viajes al exterior) quedan afuera.
- **Sin filtros globales.** No hay barra de año, moneda ni tarjeta: los viajes son en pesos y la página
  suma todas las tarjetas. La lista muestra la tarjeta en cada grupo.
- **Qué tarjetas cuentan para saber si un mes está completo:** las tarjetas (`issuer`) con algún viaje en
  los últimos 3 meses con viajes. Un resumen atrasado de una tarjeta que no se usa para Uber, o que se usó
  hace mucho, no deja parcial a Uber.
- **Mes completo:** la regla de `completeMonthRange` aplicada solo a los resúmenes de esas tarjetas. Hay
  límite arriba y abajo:
  - **Arriba:** un mes está completo cuando cada una de esas tarjetas tiene un resumen que cierra en su
    último día o después. Los meses posteriores son **parciales**: se ven con el chip «Parcial», no se
    comparan y no entran en el promedio.
  - **Abajo:** el primer mes completo es el primero que todas esas tarjetas cubren desde el inicio (el
    `desde` de `completeMonthRange`). Los meses anteriores tienen viajes sueltos de un resumen que nunca se
    importó y su total mentiría: **no se muestran** ni se navegan, como hace Gasto real.
- **Mes que se ve al entrar:** el último mes completo. Si no hay ninguno, el último mes navegable.
- **Meses navegables:** desde el primer mes completo hasta el mes del último viaje, sin huecos. Un mes sin
  viajes es un mes en $ 0 y se muestra igual. Si no hay ningún mes completo, los meses parciales igual se
  navegan, todos con el chip.
- **Ventana de las barras:** los últimos 12 meses navegables. Si el mes elegido es más viejo que esa
  ventana, la ventana termina en el mes elegido. Tocar una barra elige el mes sin mover la ventana.

## La página

```
Uber
Cuánto gastás en Uber por mes y en qué resumen se cobra cada viaje.

          ‹   Octubre 2026  [Parcial]   ›
┌ Octubre ─────────┐┌ Promedio 3 meses ┐┌ Viajes ──────────┐┌ En el año ┐
│ $ …              ││ $ …              ││ …                ││ $ …       │
│ ▲ x% vs sept.    ││ octubre x% arriba││ $ … por viaje    ││ … viajes  │
└──────────────────┘└──────────────────┘└──────────────────┘└───────────┘
Por mes
  ▁ ▃ ▂ ▅ ▃ █ ░        ← barra elegida resaltada, la parcial más tenue
Viajes de octubre                                            … viajes
  Resumen {tarjeta} · vence {fecha}                         $ …
    Mié 1 oct    UBER *TRIP                                  $ …
  Resumen {tarjeta} · vence {fecha}                         $ …
    Vie 24 oct   UBER *TRIP                                  $ …
```

**Encabezado.** El `h4` «Uber» lo pone el layout por la pestaña. Abajo, una línea de introducción como en
Suscripciones y Servicios.

**Mes.** `BudgetMonthPicker` con los meses navegables. En un mes parcial muestra el chip y su nota («Mes
parcial: faltan consumos que llegan con el próximo resumen.»).

**Indicadores** (`KpiGrid` de 4 y `Kpi`, como `SubscriptionKpiCards`):

1. **Nombre del mes**: total del mes. Abajo, la variación contra el mes anterior («▲ 12% vs septiembre»,
   «▼ 5% vs septiembre», «igual que septiembre»). Si el mes anterior está en $ 0 o no existe, no hay
   porcentaje: «sin viajes en septiembre» o «primer mes con viajes».
2. **Promedio 3 meses**: promedio del total mensual de los hasta 3 meses completos anteriores al elegido.
   Abajo, cuánto está el mes elegido arriba o abajo de ese promedio. Si hay menos de 3, promedia los que
   hay y lo dice («promedio de 2 meses»). Si no hay ninguno, muestra «—» y «sin meses anteriores para
   comparar».
3. **Viajes**: cantidad de viajes del mes. Abajo, el promedio por viaje.
4. **En el año**: total del año calendario del mes elegido, hasta ese mes incluido. Abajo, la cantidad de
   viajes.

Con el mes elegido **parcial**, el indicador 1 no compara: abajo dice «parcial». El indicador 2 sí muestra
el promedio de los meses completos, pero no el «arriba/abajo».

**Barras por mes** (`ChartCard` y `ResponsiveBar` de nivo, como `AutoTotalPaidByMonthChart`), con la ventana
descrita arriba. La barra del mes elegido va con el color principal, las
demás más tenues y la parcial con menos opacidad todavía. El tooltip muestra el total y la cantidad de
viajes. Tocar una barra elige ese mes.

**Viajes del mes.** Agrupados por resumen, ordenados por vencimiento. Cada grupo tiene el título «Resumen
{cardLabel} · vence {dueDate}» y su subtotal. Si el resumen no tiene `dueDate`, el título usa el cierre
(«cierra {closingDate}»). Cada fila: día de la semana y fecha («Mié 1 oct»), el `descriptionRaw` en chico y
el monto. Las devoluciones aparecen en su grupo con el monto en negativo. Es la misma lista en escritorio y
en el celular.

**Estados.** Carga: `CircularProgress`. Error: «No pudimos cargar los viajes.». Sin viajes: «Todavía no hay
viajes de Uber en los resúmenes importados.». Son retornos tempranos antes del JSX principal.

## Datos y piezas

- `useTransactions({ search: "uber", currency: "ARS" })` sin `page` ni `pageSize`, así el endpoint devuelve
  todos. El filtro del servidor es «contiene»; la regla fina de viaje vive en el dominio.
- `useStatements()` para `dueDate`, `closingDate` y `cardLabel` de cada resumen y para calcular el mes
  completo.
- **Dominio**, `client/src/uberTrips.ts` con su `uberTrips.test.ts`, funciones puras sin React:
  reconocer un viaje o una devolución, armar los meses navegables con sus totales, calcular el último mes
  completo, armar la vista de un mes (indicadores y grupos por resumen) y la serie de barras. Las constantes
  (patrón de nombre, cantidad de meses del promedio, meses de las barras) van ahí.
- **Vista**: `pages/UberPage.tsx`, un hook `useUberPage.ts` si la página pasa de unas 15 líneas de lógica,
  y componentes `UberKpiCards.tsx`, `charts/UberMonthlyChart.tsx` y `UberTripsList.tsx`.
- **Navegación**: pestaña en `navItems.ts`, ruta en `App.tsx` y los tests que listan pestañas y rutas
  (`navItems.test.ts`, `App.test.tsx`).

## Fuera de alcance

- Tope o presupuesto para Uber.
- Ajuste por inflación.
- Uber Eats, viajes en dólares y otros comercios (salvo Didi y Cabify, ver abajo).
- Hora, origen o destino de los viajes.
- Exportar o editar viajes desde esta página.

## Para el que lo construye

- Los montos de los tests son inventados: no usar números de la base real ni de los mockups.
- La forma de los componentes, los textos chicos y los colores salen del tema y de los componentes que ya
  existen.

## Cambio: Didi y Cabify

La pestaña sigue llamándose «Uber», pero suma también los viajes de **Didi** y **Cabify**, todo junto y sin
separar por app. En la lista, cada viaje muestra su comercio, así que se ve de qué app es.

- **Qué es un viaje:** la misma regla de antes, con la palabra sola `UBER`, `UBR` (así llegan algunos cargos
  de Uber, como `UBR* PENDING.UBER.COM`), `DIDI` o `CABIFY` en el `merchant`. Se excluyen los cargos que no son viajes según la palabra que sigue: `UBER EATS`, `UBER ONE`,
  `UBER CASH` y `DIDI FOOD`. Las apps y sus exclusiones viven en `RIDE_APPS` (`client/src/uberTrips.ts`).
- **Datos:** `GET /api/transactions` acepta `search` repetido y busca cualquiera de los comercios
  («contiene», sin distinguir mayúsculas). La página pide `search=uber&search=ubr&search=didi&search=cabify`
  en un solo pedido.
- **Textos:** la introducción y el aviso sin viajes nombran las tres apps.
