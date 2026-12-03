# Mi Ruta

App para repartidores en moto (Uber Eats y PedidosYa). Registras cada pedido y la app reparte la plata sola entre **bencina**, **cuota de la moto** y tus bolsillos (**personal, mantención, ahorro, inversión**).

Funciona en el celular como app instalable (PWA), sin internet, y los datos quedan guardados en el teléfono.

## Cómo reparte cada pedido

1. **Ingreso** = monto + propina + bono − impuesto retenido (campo `descuento`).
2. **Bencina primero:** km del pedido × costo por km. El costo se calcula solo con tus cargas de bencina (o usas un valor fijo).
3. **El resto (neto) se divide en dos fases:**

| Bolsillo | Fase 1 · juntando cuota | Fase 2 · cuota lista |
|---|---|---|
| Cuota moto | **automático 55–85 %** (72 % en modo fijo) | **15 %** adelanto para el mes siguiente |
| Personal | 15 % | **40 %** |
| Mantención | 8 % | 10 % |
| Ahorro | 5 % | 20 % |
| Inversión | 0 % | 15 % |

En fase 1, con el modo **automático**, cada pedido mira cuánto falta para los $160.000 y cuántos días quedan para el **día 21 del ciclo**, y ajusta el % de cuota entre 55 % y 85 %. Si vas adelantado baja, si vas atrasado sube. Lo que no va a la cuota se reparte en la proporción de la fase 1 (15:8:5:0).

El pedido que completa la cuota se divide: una parte con fase 1 y el resto con fase 2. El **adelanto** se suma al mes siguiente, que parte con esa plata ya abonada.

Con $80.000–$100.000 brutos a la semana (3–4 días), la simulación de `src/lib/engine.test.ts` deja la cuota lista alrededor del **día 20–21**, y en la **semana 4** lo que va para ti casi se triplica.

Todo se cambia en **Ajustes**.

## Novedades de la versión 2

- **Registro rápido:** monto grande, recuerda la última plataforma y botón **Guardar y otro** para anotar varios pedidos seguidos.
- **Impuesto automático:** si anotas el monto antes del impuesto, la app resta la retención (15,25 % en 2026) en cada pedido. Resumen muestra lo retenido en el año.
- **Pendientes en Inicio:** pagar la cuota del mes ("Ya la pagué"), respaldar los datos, mantenciones próximas e instalar la app.
- **Accesos rápidos:** pedido, bencina, gasto y pagar cuota, como en una app de banco.
- **Mi moto:** anotas el kilometraje al cargar bencina (opcional) y la app calcula km por litro, costo real por km, % de km sin pedido y te avisa el cambio de aceite, la cadena y los frenos.
- **Respaldo con un toque:** se comparte por WhatsApp, Drive o correo; aviso si llevas 7 días sin respaldar.
- **Proyección:** fecha aproximada en que la cuota queda lista e ingreso estimado al cierre del mes.
- **Jornada en vivo:** pedidos, ingreso y $ por hora desde que la iniciaste.
- Movimientos editables y comparación con los mismos días del mes anterior.

## Pantallas

- **Inicio:** saldo total, avance de la cuota con fecha meta, bolsillos, semana actual y últimos pedidos. Botón + para registrar.
- **Pedidos:** por día, semana, mes o ciclo, filtro por app, editar y eliminar.
- **Resumen:** cómo se repartió cada semana, Uber vs PedidosYa, mejores horarios y consejos.
- **Ajustes:** cuota, día de pago, modo automático, %, bencina, respaldo e importación.
- Al tocar un bolsillo: saldo, movimientos y acción (pagar cuota, cargar bencina, registrar gasto).

## Desarrollo

```bash
npm install
npm run dev      # abre en http://localhost:5173
npm test         # pruebas del motor de reparto
npm run build    # genera dist/
```

## Publicar gratis (GitHub Pages)

1. En GitHub: **Settings → Pages → Source: GitHub Actions**.
2. Cada push a `main` corre las pruebas, compila y publica en `https://<tu-usuario>.github.io/mi-ruta/`.
3. En el celular abre ese link y elige **Agregar a pantalla de inicio** (Chrome: menú ⋮ → Instalar app).

## Estructura

```
src/lib/engine.ts      motor de reparto, impuesto, proyección y aviso de cuota (puro, con pruebas)
src/lib/moto.ts        kilometraje, rendimiento y mantenciones (puro, con pruebas)
src/lib/store.ts       guardado en el teléfono, migración, respaldo, importar/exportar
src/screens/           Inicio, Pedidos, Resumen, Ajustes
src/components/        hojas de pedido, movimiento y bolsillo
```
