# Resumen de inversiones para Claude Duet — diseño

Fecha: 2026-12-22. Estado: a revisar en el PR.

## Objetivo

Que Claude Duet mande de lunes a viernes un resumen corto de cómo le fue a cada activo, con alguna noticia. Duet no
puede entrar a Ledgerly ni a las fuentes de precios, así que Ledgerly deja cada día un archivo chico en una carpeta
privada de Google Drive y Duet lo lee. Como el archivo sale de la base de producción, se actualiza solo al comprar o
vender.

## Decisiones tomadas

Las de la conversación:

- **Automático**, como la integración de Daily.
- **Solo tickers y porcentajes.** Nunca montos, cantidades, aportes ni patrimonio, porque el archivo sale de Ledgerly.
- Es para informarse, sin recomendaciones.
- **El resumen sale a las 11:30**, cuando abre el mercado de Estados Unidos.

Las mías, a revisar:

- **Corre en la Mac con launchd, no en el cron de Vercel.** Usa lo que ya está: `ATLAS_URL` (la de `bun run backup`) y
  el conector de Drive de `claude`. Desde Vercel haría falta guardar una credencial nueva de Google con acceso a ese
  Drive, y en el plan Hobby el cron puede correr hasta una hora tarde. El costo: la Mac tiene que estar despierta.
- **Solo lectura.** No usa la regeneración que guarda valuaciones: calcula en memoria con las mismas funciones. Se
  conecta sin crear colecciones ni índices.
- **De un activo sin instrumento sale solo la clase.** El nombre es texto libre y puede decir algo privado. Tampoco sale
  su rendimiento, porque depende de cuándo se cargó el último valor.
- **Cuenta la última rueda completa**, no el día en curso: a las 11:30 BYMA abrió hace una hora. Lo que va del día sale
  aparte.
- **Tampoco salen los precios ni la fecha de compra.** No hacen falta para el resumen.

## Qué lleva el archivo

`inversiones-<día>.json`, validado con `investmentSummarySchema` antes de publicar. El esquema es estricto: un campo de
más corta la publicación.

```json
{
  "tipo": "inversiones",
  "dia": "2026-12-22",
  "generado": "2026-12-22T11:20:00-03:00",
  "rueda": { "hoy": "si", "ultima": "2026-12-21" },
  "activos": [
    {
      "ticker": "GGAL",
      "clase": "acciones",
      "fuente": "acciones",
      "moneda": "ARS",
      "precio": { "fecha": "2026-12-21", "hora": null, "viejo": false },
      "variacion": { "dia": 1.2, "semana": -3.4, "mes": 5.6 },
      "hoyVa": { "porcentaje": 0.4, "hora": "11:15" },
      "desdeLaCompra": { "ars": 10.5, "usd": 2.1 }
    }
  ],
  "sinTicker": ["bonos"],
  "sinPrecio": [],
  "control": "0123456789ab"
}
```

- `activos`: los instrumentos con tenencia hoy, por orden alfabético. Los del mismo ticker van juntos.
- `variacion`: en la moneda en que cotiza (`moneda`). El cierre de `precio.fecha` contra el anterior, el de 7 días antes y
  el de un mes antes. En cripto, `dia` son las últimas 24 horas. `null` si no hay dato.
- `hoyVa`: el precio de hoy contra ese cierre, con su hora. `null` en cripto, si no operó o si el precio es de antes de las
  10:50.
- `desdeLaCompra`: el mismo rendimiento que muestra Inversiones (`buildInvestments`), en pesos y en dólares MEP.
- `precio.viejo`: el precio es anterior a la última rueda.
- `sinPrecio`: tickers sin ningún precio.
- `control`: los primeros 12 caracteres del SHA-256 de `JSON.stringify(activos)`. El archivo lo copia un modelo al
  crearlo en Drive; con esto Duet detecta si cambió un número.

No lleva cupones ni dividendos: el día que un bono corta cupón, su precio baja y la variación lo muestra como una caída.

## Precios y horarios

- BYMA abre a las 10:30. Desde el 2 de noviembre de 2026 acciones y CEDEARs operan hasta las 18:00 y los bonos hasta las
  17:00.
- El cierre sale del historial de data912, o de los cierres propios si no lo tiene. La vela de hoy no se usa.
- data912 no es en tiempo real y puede responder desde una caché. La hora de `hoyVa` es la de la consulta menos el
  encabezado `Age` de la respuesta. Se pide 10:50 como mínimo para no tomar un precio de la rueda anterior como de hoy.
- Feriados: los de ArgentinaDatos, sin los puentes turísticos, porque BYMA opera. El 31 de diciembre no hay rueda. Si el
  calendario no responde, `rueda.hoy` queda en `sin-confirmar`.
- Un cierre con fecha de un feriado se descarta: los cierres propios guardan uno, con el precio de la rueda anterior.
- Ninguna rueda se cuenta dos veces: Duet no publica en feriados, y entre dos días con rueda la última completa siempre
  cambia.
- Cuando Estados Unidos está en horario de verano, su mercado abre a las 10:30 de Argentina. El resumen sigue a las 11:30.

## Cuándo corre

De lunes a viernes a las 11:20, o a las horas de `DUET_HORARIOS`. Si la Mac se despierta más de 10 minutos tarde, no
publica: Duet ya no lo leería, y a las 11:30 Daily usa `claude` en la misma Mac. Si igual se superponen no se pisan, porque
son procesos y archivos distintos. Se crea un archivo por corrida, porque el conector de Drive no puede reescribir uno;
vale el más nuevo.

## Fallas

Ninguna afecta a la app: es un proceso aparte que nadie importa. Si falla una fuente, ese ticker sale en `sinPrecio` o
con su último cierre. Si falla la base o Drive, no publica y el motivo queda en `~/Library/Logs/ledgerly-duet.log`, sin
la URL de Atlas. A `claude` no se le pasan las variables del `.env`.

## Qué falta ver en una corrida real

- Que a las 11:20 el historial de data912 ya tenga el cierre de la rueda anterior. Si no lo tiene, `precio.viejo` es `true`.
- Que data912 mande `Age` y el volumen del día como se espera.
- La publicación en Drive desde launchd, con Claude Code de la Mac.
