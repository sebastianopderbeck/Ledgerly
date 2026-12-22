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
- **Solo tickers y porcentajes.** Nunca montos, cantidades, aportes ni patrimonio: el Drive es de una cuenta de
  trabajo y sus administradores podrían verlo.
- Es para informarse, sin recomendaciones.

Las mías, a revisar:

- **Corre en la Mac con launchd, no en el cron de Vercel.** Usa lo que ya está: `ATLAS_URL` (la de `bun run backup`) y
  el conector de Drive de `claude`. Desde Vercel haría falta guardar una credencial nueva de Google con acceso a ese
  Drive, y en el plan Hobby el cron puede correr hasta una hora tarde. El costo: la Mac tiene que estar despierta.
- **Solo lectura.** No usa la regeneración que guarda valuaciones: calcula en memoria con las mismas funciones. Se
  conecta sin crear colecciones ni índices.
- **De un activo sin instrumento sale solo la clase.** El nombre es texto libre y puede decir algo privado. Tampoco sale
  su rendimiento, porque depende de cuándo se cargó el último valor.
- **Tampoco salen los precios ni la fecha de compra.** No hacen falta para el resumen.

## Qué lleva el archivo

`inversiones-<día>.json`, validado con `investmentSummarySchema` antes de publicar. El esquema es estricto: un campo de
más corta la publicación.

```json
{
  "tipo": "inversiones",
  "dia": "2026-12-22",
  "generado": "2026-12-22T18:05:00-03:00",
  "rueda": "si",
  "activos": [
    {
      "ticker": "GGAL",
      "clase": "acciones",
      "fuente": "acciones",
      "moneda": "ARS",
      "precio": { "fecha": "2026-12-22", "hora": "17:58", "esCierre": false, "viejo": false },
      "variacion": { "dia": 1.2, "semana": -3.4, "mes": 5.6 },
      "desdeLaCompra": { "ars": 10.5, "usd": 2.1 }
    }
  ],
  "sinTicker": ["bonos"],
  "sinPrecio": [],
  "control": "0123456789ab"
}
```

- `activos`: los instrumentos con tenencia hoy, por orden alfabético. Los del mismo ticker van juntos.
- `variacion`: en la moneda en que cotiza (`moneda`), contra el cierre anterior, el de 7 días antes y el de un mes antes.
  `null` si no hay un cierre cercano.
- `desdeLaCompra`: el mismo rendimiento que muestra Inversiones (`buildInvestments`), en pesos y en dólares MEP.
- `precio.viejo`: el precio es anterior a la última rueda.
- `sinPrecio`: tickers sin ningún precio.
- `control`: los primeros 12 caracteres del SHA-256 de `JSON.stringify(activos)`. El archivo lo copia un modelo al
  crearlo en Drive; con esto Duet detecta si cambió un número.

No lleva cupones ni dividendos: el día que un bono corta cupón, su precio baja y la variación lo muestra como una caída.

## Precios y horarios

- Desde el 2 de noviembre de 2026 acciones y CEDEARs operan de 10:30 a 18:00 y los bonos hasta las 17:00.
- data912 no es en tiempo real y puede responder desde una caché. La hora del precio es la de la consulta menos el
  encabezado `Age` de la respuesta. Un precio cuenta como cierre recién 20 minutos después de que cierra su rueda.
- Un ticker con volumen 0 en el día usa el último cierre.
- Feriados: los de ArgentinaDatos, sin los puentes turísticos, porque BYMA opera. El 31 de diciembre no hay rueda. Si el
  calendario no responde, `rueda` queda en `sin-confirmar`.
- Cripto cotiza siempre. El día se cuenta desde el cierre UTC anterior, a las 21:00 de Argentina.

## Cuándo corre

De lunes a viernes a las 18:05, o a las horas de `DUET_HORARIOS`. Si la Mac se despierta más de 30 minutos tarde, no
publica. Se crea un archivo por corrida, porque el conector de Drive no puede reescribir uno; vale el más nuevo.

## Fallas

Ninguna afecta a la app: es un proceso aparte que nadie importa. Si falla una fuente, ese ticker sale en `sinPrecio` o
con su último cierre. Si falla la base o Drive, no publica y el motivo queda en `~/Library/Logs/ledgerly-duet.log`, sin
la URL de Atlas. A `claude` no se le pasan las variables del `.env`.

## Qué falta ver en una corrida real

- Que data912 mande `Age` y volumen 0 como se espera.
- La publicación en Drive desde launchd, con Claude Code de la Mac.
