# Mi Ruta — guía para Claude Code

App PWA (Vite + React 19 + TypeScript) para un repartidor en moto en Chile que trabaja con Uber Eats y PedidosYa. El dueño no es programador: explícale en español simple y muéstrale el resultado.

## Comandos
- `npm run dev` — servidor local
- `npm test` — pruebas del motor (`src/lib/engine.test.ts`); córrelas tras cualquier cambio en `engine.ts`
- `npm run build` — `tsc -b` + build; debe pasar sin errores antes de hacer commit

## Reglas del negocio (no romper)
- Montos en CLP enteros, formato `$160.000` (`clp()` en `src/lib/format.ts`).
- Ingreso = monto + propina + bono − descuento del pedido. La bencina (km × costo/km) se aparta antes del reparto; las cargas se pagan desde el bolsillo Bencina.
- Fase 1 hasta juntar la cuota del ciclo (por defecto fija 80/8/4/4/4: todos los bolsillos > 0); fase 2 después (20/30/15/20/15). En fase 2, `cuota` = adelanto que pasa al ciclo siguiente como arrastre.
- Modo auto: % de cuota = falta ÷ (neto diario esperado × días hasta `diaObjetivo`), limitado a [pctMin, pctMax].
- Todo el neto debe terminar en algún bolsillo (hay prueba para eso).
- Los datos viven en `localStorage` (clave `mi-ruta-v2`, no cambiarla). Si agregas campos, complétalos en `normalizar()` de `store.ts` para que los datos antiguos sigan funcionando; nunca los borres. Migraciones de una sola vez: subir `REV` y condicionarlas a `rev` (hoy 3).
- Descuentos solo manuales (no hay impuesto automático): `descuento` del pedido (Uber, el mismo día) y la lista `descuentos` (semanal de PedidosYa u otros). Un descuento suelto se reparte como neto negativo con los % de la fase en que va el ciclo (`repartir` en engine.ts).
- La cuota se paga el día de corte con lo juntado en el ciclo anterior (`cuotaPorPagar`). Un movimiento `cuota` dentro del ciclo la marca pagada.
- Moto (`moto.ts`): lecturas del odómetro vienen de cargas de bencina (`odometro`) o de `lecturas`; sin dos lecturas se usa `RATIO_BASE` (1,3 km reales por km de pedido).

## Estilo
- Diseño sobrio tipo app de banco: fondo `#F3F3F0`, superficies blancas planas sin sombras, texto `#0D0E10`, acento verde `#0E7A63`, fuente Geist (Inter de respaldo). Listas con separadores finos, botones principales negros, sin degradados ni íconos de colores. El usuario pidió explícitamente que no parezca "app de IA barata".
- Pensado primero para celular (390 px). Botones de al menos 44 px.
- Textos de la interfaz en español de Chile, cortos y directos.
- No mostrar metas de ingreso semanal: lo importante para el usuario es completar la cuota mientras se gana, se ahorra, se invierte y se junta para mantención.
