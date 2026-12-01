# Corregir un aporte o retiro desde «Anotar aporte» — diseño

Fecha: 2026-12-01
Estado: en revisión.

## Objetivo

Lo mismo que se hizo en «Anotar valor» (`2026-12-01-corregir-valor-inversion-design.md`), pero para aportes y
retiros: si cargaste uno mal, lo corregís o lo borrás desde la misma hoja donde lo anotaste. Hoy solo se borran
desde «Editar activo» y no hay forma de corregirlos.

## Enfoques considerados

- **A. Endpoint nuevo para editar un movimiento (elegido).** `PATCH /net-worth/assets/:id/movements/:movementId`
  con fecha, tipo y monto. Es atómico y el movimiento conserva su id.
- B. Solo tachito: para corregir, borrar y volver a cargar. Sin cambios en el server, pero corregir lleva dos pasos.
- C. Que el lápiz borre y cree desde el cliente: descartado, porque si la creación falla después del borrado el
  aporte se pierde.

## Diseño

```
Inversión   [ Cocos · Acciones · ARS ▾ ]
            [ Aporte | Retiro ]
Fecha       [ 2026-12-01 ]
Monto       [ 500.000 ]
Valor de la inversión después del aporte [      ]
            [ Guardar ]
─ Aportes y retiros ─────────────────
2026-11-10 · Aporte · $ 500.000,00   ✏️ 🗑
2026-06-10 · Retiro · $ 200.000,00   ✏️ 🗑
```

### Server

- `PATCH /net-worth/assets/:id/movements/:movementId` con `{ fecha, tipo, monto }`, todos obligatorios
  (`investmentMovementUpdateSchema` en `shared`, estricto). Reemplaza esos tres campos y conserva el id. Responde
  el activo, como las otras rutas de movimientos.
- Errores, con los mensajes que ya existen: cuerpo inválido o monto ≤ 0 → 400 «Datos del movimiento inválidos»;
  fecha futura → 400 «La fecha del movimiento no puede ser futura»; activo inexistente o de otro usuario → 404;
  movimiento inexistente → 404 «Movimiento no encontrado».
- No toca las valuaciones.

### Hoja «Anotar aporte»

Igual que «Anotar valor», salvo lo que cambia por ser movimientos:

- Debajo del formulario, «Aportes y retiros» de la inversión elegida, del más nuevo al más viejo:
  `<fecha> · Aporte|Retiro · <monto>`, con lápiz y tachito en cada fila. Sin inversión elegida no hay lista.
- **Lápiz:** carga el movimiento en el formulario, que pasa a decir «Corregir aporte del <fecha>» (o «retiro»).
  **La fecha y el tipo se pueden cambiar**, porque el movimiento se identifica por su id y no por la fecha. El foco
  va al monto. «Guardar» manda el PATCH y cierra la hoja; «Cancelar» vuelve a anotar uno nuevo. Elegir otra
  inversión también sale de la corrección.
- **Corrigiendo, no se muestra «Valor de la inversión después del aporte»:** ese campo anota una valuación aparte,
  que no queda atada al movimiento; se corrige desde «Anotar valor».
- **Tachito:** siempre está (el server deja borrar cualquier movimiento). Pide confirmación: «¿Borrar el aporte
  del <fecha> (<monto>)?». La hoja queda abierta. Si se borra el movimiento que se estaba corrigiendo, el
  formulario vuelve a «nuevo», solo si el borrado sale bien.
- Como en «Anotar valor»: el error que se ve es el del último intento y se limpia al empezar otra acción; mientras
  hay un borrado en curso los tachitos quedan deshabilitados.

### Lógica fuera de la vista

- Funciones puras en `client/src/investmentForms.ts`, con tests: las filas de la lista, el borrador de una
  corrección, el título, el texto de la confirmación, el pedido de corrección y cómo queda el formulario después
  de borrar.
- Hook `useUpdateInvestmentMovement` en `api/hooks.ts`. El estado de la corrección vive en
  `useInvestmentMovementForm`; los pedidos y los errores, en un hook de la hoja, como `useInvestmentValueSheet`.
- `aria-label` de las filas: `corregir aporte del <fecha>` / `borrar retiro del <fecha>`, como en «Editar activo».

## Fuera de alcance

- «Editar activo» no cambia.
- Corregir un movimiento no toca la valuación que se haya anotado con él.

## Queda para quien lo construya

- Si `ValuationList` y la lista de movimientos comparten un componente.
