# Mi Ruta

App para repartidores en moto (Uber Eats y PedidosYa). Registras cada pedido y la app reparte la plata sola entre **bencina**, **cuota de la moto** y tus bolsillos (**personal, mantención, ahorro, inversión**).

Funciona en el celular como app instalable (PWA), sin internet, y los datos quedan guardados en el teléfono.

## Cómo reparte cada pedido

1. **Ingreso** = monto + propina + bono − descuento del pedido (si lo hay).
2. **Bencina primero:** km del pedido × costo por km. El costo se calcula solo con tus cargas de bencina (o usas un valor fijo). Las cargas se pagan desde el bolsillo Bencina.
3. **El resto (neto) se divide en dos fases:**

| Bolsillo | Mientras juntas la cuota | Con la cuota lista |
|---|---|---|
| Cuota moto | **80 %** | **20 %** de adelanto para el mes siguiente |
| Personal | 8 % | 30 % |
| Mantención | 4 % | 15 % |
| Ahorro | 4 % | 20 % |
| Inversión | 4 % | 15 % |

Con $80.000–$100.000 a la semana (3–4 días) y descuentos de ~15 %, la cuota de $160.000 queda lista entre los días 14 y 22 del mes según el ritmo; todos los bolsillos reciben algo desde el primer pedido. El pedido que completa la cuota se divide: una parte con los % de antes y el resto con los de después. El **adelanto** se suma al mes siguiente, que parte con esa plata ya abonada.

Existe además un modo **automático** (Ajustes) que ajusta el % de cuota para llegar a una fecha meta.

## Descuentos (manuales)

Los descuentos se anotan cuando de verdad ocurren: **PedidosYa** descuenta una vez a la semana y **Uber** el mismo día. Se registran con el botón **Descuento** de Inicio (o, para Uber, en el campo Descuento del pedido). Un descuento suelto se resta de los bolsillos con los mismos % de la fase en que va el mes, porque esa plata nunca llega.

## Novedades

**2.1**
- Descuentos solo manuales: botón Descuento para el semanal de PedidosYa y el del día de Uber.
- Nuevo reparto: 80 % a la cuota hasta completarla (todos los bolsillos siempre reciben algo) y después 20 % de adelanto con el resto equilibrado.
- Sin meta semanal: la semana muestra cuánto fue a cuota, para ti, ahorro, inversión, mantención y bencina.
- Diseño nuevo, más sobrio: listas tipo banco, tipografía Geist, un solo color de acento.
- Uber vs PedidosYa se compara antes de descuentos, para que el semanal de PedidosYa no la castigue.

**2.0**
- Registro rápido con **Guardar y otro**, pendientes en Inicio (pagar cuota, respaldo, mantenciones, instalar), accesos rápidos.
- **Mi moto:** kilometraje opcional al cargar bencina → km por litro, costo real por km, % de km sin pedido y avisos de aceite, cadena y frenos.
- Respaldo con un toque (WhatsApp, Drive, correo), jornada en vivo, proyección de la cuota y movimientos editables.

## Pantallas

- **Inicio:** saldo total, accesos rápidos, pendientes, avance de la cuota, bolsillos, a dónde fue la plata de la semana, mi moto y actividad reciente.
- **Pedidos:** pedidos y descuentos por día, semana, mes o ciclo, filtro por app, editar y eliminar.
- **Resumen:** cómo se repartió cada semana, descuentos del año, Uber vs PedidosYa, mejores horarios y consejos.
- **Ajustes:** cuota, día de pago, %, descuentos, bencina, mantenciones, respaldo e importación.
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
