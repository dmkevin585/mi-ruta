import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, calcular, addDays, impuestoDe, cuotaPorPagar, proyeccion, type Pedido, type Config } from './engine'

// Simula un mes: `dias` días de reparto por semana, `semanal` de ingreso bruto por semana.
function simular(semanal: number, diasSemana: number[], cfg: Config = DEFAULT_CONFIG, meses = 1) {
  const pedidos: Pedido[] = []
  let id = 0
  const inicio = '2026-11-01' // domingo
  for (let d = 0; d < 30 * meses; d++) {
    const fecha = addDays(inicio, d)
    const dow = new Date(fecha + 'T12:00').getDay()
    if (!diasSemana.includes(dow)) continue
    const porDia = semanal / diasSemana.length
    for (let i = 0; i < 6; i++) {
      pedidos.push({ id: String(id++), app: i % 2 ? 'uber' : 'pya', monto: porDia / 6, propina: 0, bono: 0, descuento: 0, km: 4, minutos: 20, fecha, hora: `${12 + i}:00` })
    }
  }
  return { r: calcular(cfg, pedidos, []), pedidos }
}

describe('reparto con cuota de $160.000', () => {
  it('con $90.000 a la semana (4 días) la cuota queda lista cerca del día 21', () => {
    const { r } = simular(90000, [4, 5, 6, 0])
    const c = r.ciclos['2026-11-01']
    expect(c.listaEl).not.toBeNull()
    const dia = Number(c.listaEl!.slice(8))
    expect(dia).toBeGreaterThanOrEqual(16)
    expect(dia).toBeLessThanOrEqual(23)
  })

  it('con $80.000 a la semana (3 días) igual se completa dentro del mes', () => {
    const { r } = simular(80000, [5, 6, 0])
    const c = r.ciclos['2026-11-01']
    expect(c.listaEl).not.toBeNull()
    expect(Number(c.listaEl!.slice(8))).toBeLessThanOrEqual(26)
  })

  it('nunca junta más que la cuota en el ciclo; lo extra va a adelanto', () => {
    const { r } = simular(150000, [1, 2, 3, 4, 5])
    const c = r.ciclos['2026-11-01']
    expect(c.pagado).toBeCloseTo(160000, 0)
    expect(c.adelanto).toBeGreaterThan(0)
  })

  it('cada peso del neto termina en algún bolsillo', () => {
    const { r } = simular(90000, [4, 5, 6, 0])
    for (const a of Object.values(r.asign)) {
      const suma = a.cuota + a.adelanto + a.personal + a.mant + a.ahorro + a.inv
      expect(suma).toBeCloseTo(a.neto, 6)
    }
  })

  it('el adelanto pasa al mes siguiente como cuota ya pagada', () => {
    const { r } = simular(120000, [1, 2, 3, 4, 5], DEFAULT_CONFIG, 2)
    const nov = r.ciclos['2026-11-01']
    const dic = r.ciclos['2026-12-01']
    expect(dic.arrastre).toBeCloseTo(Math.min(nov.adelanto, 160000), 0)
  })

  it('modo fijo usa exactamente el % de fase 1', () => {
    const cfg = { ...DEFAULT_CONFIG, modoCuota: 'fijo' as const }
    const { r } = simular(90000, [4, 5, 6, 0], cfg)
    const primero = Object.values(r.asign)[0]
    expect(primero.cuota / primero.neto).toBeCloseTo(0.72, 6)
  })
})

describe('impuesto automático', () => {
  it('no resta nada mientras no se elige el modo', () => {
    expect(impuestoDe(DEFAULT_CONFIG, 5000, 0, 1000)).toBe(0)
  })
  it('resta 15,25% de monto + bono, sin tocar la propina', () => {
    const cfg = { ...DEFAULT_CONFIG, impuestoModo: 'auto' as const }
    expect(impuestoDe(cfg, 4000, 1000, 2000)).toBe(763) // 5.000 × 15,25%
  })
})

describe('cuota por pagar', () => {
  it('avisa al empezar un ciclo nuevo y deja de avisar al registrar el pago', () => {
    const { r, pedidos } = simular(90000, [4, 5, 6, 0])
    const hoy = '2026-12-02'
    const aviso = cuotaPorPagar(DEFAULT_CONFIG, r, pedidos, [], hoy)
    expect(aviso).not.toBeNull()
    expect(aviso!.juntado).toBeCloseTo(160000, 0)
    const pago = { id: 'p', tipo: 'cuota' as const, monto: 160000, fecha: '2026-12-01', nota: '' }
    expect(cuotaPorPagar(DEFAULT_CONFIG, r, pedidos, [pago], hoy)).toBeNull()
  })
  it('no avisa si no hay pedidos de ciclos anteriores', () => {
    const { r, pedidos } = simular(90000, [4, 5, 6, 0])
    expect(cuotaPorPagar(DEFAULT_CONFIG, r, pedidos, [], '2026-11-20')).toBeNull()
  })
})

describe('proyección', () => {
  it('estima una fecha para la cuota dentro del ciclo con un ritmo normal', () => {
    const { r, pedidos } = simular(90000, [4, 5, 6, 0])
    const p = proyeccion(DEFAULT_CONFIG, r, pedidos.filter((x) => x.fecha <= '2026-11-12'), '2026-11-12')
    expect(p.estimado).toBe(false)
    expect(p.ingresoFinal).toBeGreaterThan(300000)
  })
})
