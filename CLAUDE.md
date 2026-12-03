# Mi Ruta — guía para Claude Code

App PWA (Vite + React 19 + TypeScript) para un repartidor en moto en Chile que trabaja con Uber Eats y PedidosYa. El dueño no es programador: explícale en español simple y muéstrale el resultado.

## Comandos
- `npm run dev` — servidor local
- `npm test` — pruebas del motor (`src/lib/engine.test.ts`); córrelas tras cualquier cambio en `engine.ts`
- `npm run build` — `tsc -b` + build; debe pasar sin errores antes de hacer commit

## Reglas del negocio (no romper)
- Montos en CLP enteros, formato `$160.000` (`clp()` en `src/lib/format.ts`).
- Ingreso = monto + propina + bono − descuento. La bencina (km × costo/km) se aparta antes del reparto.
- Fase 1 hasta juntar la cuota del ciclo; fase 2 después. En fase 2, `cuota` = adelanto que pasa al ciclo siguiente como arrastre.
- Modo auto: % de cuota = falta ÷ (neto diario esperado × días hasta `diaObjetivo`), limitado a [pctMin, pctMax].
- Todo el neto debe terminar en algún bolsillo (hay prueba para eso).
- Los datos viven en `localStorage` (clave `mi-ruta-v2`, no cambiarla). Si agregas campos, complétalos en `normalizar()` de `store.ts` para que los datos antiguos sigan funcionando; nunca los borres.
- `descuento` de cada pedido = impuesto retenido. Con `impuestoModo: 'auto'` se calcula al registrar (`impuestoDe`: monto + bono, propina opcional) y queda guardado en el pedido; cambiar el % no recalcula pedidos viejos.
- La cuota se paga el día de corte con lo juntado en el ciclo anterior (`cuotaPorPagar`). Un movimiento `cuota` dentro del ciclo la marca pagada.
- Moto (`moto.ts`): lecturas del odómetro vienen de cargas de bencina (`odometro`) o de `lecturas`; sin dos lecturas se usa `RATIO_BASE` (1,3 km reales por km de pedido).

## Estilo
- Diseño claro tipo app de banco: fondo `#F3F4F8`, tarjetas blancas, azul `#1F4FFF`, fuente Plus Jakarta Sans.
- Pensado primero para celular (390 px). Botones de al menos 44 px.
- Textos de la interfaz en español de Chile, cortos y directos.
