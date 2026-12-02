# Corregir un valor desde la hoja «Anotar valor» — diseño

Fecha: 2026-12-01
Estado: en revisión.

## Objetivo

Cargué un monto mal en una inversión y quiero corregirlo desde la misma hoja donde lo anoté. Hoy la hoja
«Anotar valor» solo agrega: no muestra lo cargado. Corregir o borrar está escondido en «Editar activo» (se
llega tocando el nombre de la inversión en la tabla), y para corregir hay que volver a cargar el valor con la
misma fecha.

## Enfoques considerados

- **A. Lista de valores anotados con lápiz y tachito, debajo del formulario (elegido).** Cubre tanto el error
  recién hecho como uno viejo y usa lo que el server ya hace: guardar con la fecha de un valor existente lo
  pisa (`PATCH /net-worth/assets/:id` con `valuacion`) y borrar un valor tiene su endpoint
  (`DELETE /net-worth/assets/:id/valuations/:fecha`).
- B. Edición en la misma fila de la lista: te ahorra un paso, pero en el celular quedan dos formularios en una
  hoja chica, y hay más estados que manejar.
- C. Avisar «vas a reemplazar $ X» y ofrecer «Deshacer» después de guardar: solo sirve para el error del
  momento, no para uno de hace días.

## Diseño

```
Inversión   [ Cocos · Acciones · ARS ▾ ]
Fecha       [ 2026-12-01 ]
Valor       [ 1.250.000 ]
            [ Guardar ]
─ Valores anotados ─────────────
2026-12-01 · $ 1.250.000   ✏️ 🗑
2026-11-01 · $ 1.180.000   ✏️ 🗑
```

Lo que se decidió en la conversación:

- Debajo del formulario se ven los valores anotados de la inversión elegida, del más nuevo al más viejo, cada
  uno con un lápiz y un tachito.
- El lápiz carga ese valor en el formulario, que pasa a decir «Corregir valor del <fecha>». Al guardar, se pisa
  ese valor.
- El tachito pide confirmación y borra.

Decisiones mías (a revisar):

- **Corrigiendo, la fecha queda fija.** El server no mueve un valor de fecha: si se pudiera cambiar, se crearía
  un valor nuevo y el mal cargado seguiría ahí. Para cambiar la fecha hay que borrarlo y cargarlo de nuevo.
- **«Cancelar» vuelve a anotar uno nuevo.** Corrigiendo, al lado de «Guardar» aparece «Cancelar», que deja el
  formulario como al abrir la hoja. Elegir otra inversión también sale de la corrección.
- **Sin tachito cuando hay un solo valor.** El server no deja borrar la única valuación de una inversión
  (409); ese valor se corrige con el lápiz.
- **Guardar una corrección cierra la hoja**, igual que guardar un valor nuevo hoy. Borrar no la cierra: la
  lista se actualiza ahí mismo. Si se borra el valor que se estaba corrigiendo, el formulario vuelve a «nuevo».
- **Confirmación con el `ConfirmDialog` existente:** «¿Borrar el valor del <fecha> (<monto>)?». Un error al
  borrar se muestra en la hoja, como el de guardar.
- **Sin inversión elegida no hay lista** (pasa cuando hay varias y la hoja se abre desde el botón de arriba).
- **Lógica fuera de la vista:** el borrador de una corrección, si un valor se puede borrar y el texto de la
  confirmación son funciones puras en `client/src/investmentForms.ts`, con sus tests en
  `investmentForms.test.ts`. El estado de la corrección vive en `useInvestmentValueForm`.

## Fuera de alcance

- La hoja «Anotar aporte»: sigue igual. Sus aportes se borran desde «Editar activo», como hoy.
- «Editar activo» no cambia.
- No se toca el server.

## Queda para quien lo construya

- Cómo se ve la lista (`List` denso con `IconButton` y `aria-label`, como las listas de «Editar activo»).
- Si la lista muestra todos los valores o se recorta: con muchos valores, la hoja scrollea.
