import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, type Movimiento, type Pedido } from './engine'
import { motoInfo, RATIO_BASE } from './moto'

const ped = (fecha: string, km: number): Pedido => ({ id: fecha + km, app: 'pya', monto: 3000, propina: 0, bono: 0, descuento: 0, km, minutos: 15, fecha, hora: '13:00' })

describe('moto', () => {
  it('sin lecturas no inventa kilometraje', () => {
    const m = motoInfo(DEFAULT_CONFIG, [], [], [])
    expect(m.actual).toBeNull()
    expect(m.estados.every((e) => e.nivel === 'sin')).toBe(true)
  })

  it('calcula km por litro, km sin pedido y estima el kilometraje actual', () => {
    const movs: Movimiento[] = [
      { id: 'a', tipo: 'bencina', monto: 6000, litros: 4.5, odometro: 10000, fecha: '2026-11-01', nota: '' },
      { id: 'b', tipo: 'bencina', monto: 6000, litros: 4.5, odometro: 10180, fecha: '2026-11-08', nota: '' },
    ]
    const pedidos = [ped('2026-11-03', 60), ped('2026-11-06', 60), ped('2026-11-10', 20)]
    const m = motoInfo(DEFAULT_CONFIG, pedidos, movs, [])
    expect(m.kmPorLitro).toBeCloseTo(40, 5) // 180 km con 4,5 L
    expect(m.ratio).toBeCloseTo(1.5, 5) // 180 km reales por 120 km de pedidos
    expect(m.actual).toBe(10180 + 30) // 20 km de pedido × 1,5
  })

  it('avisa cuando una mantención está cerca o vencida', () => {
    const cfg = { ...DEFAULT_CONFIG, mantenciones: [
      { id: 'aceite', nombre: 'Aceite', cadaKm: 1500, ultimoKm: 9000 },
      { id: 'cadena', nombre: 'Cadena', cadaKm: 500, ultimoKm: 9600 },
      { id: 'frenos', nombre: 'Frenos', cadaKm: 3000, ultimoKm: 9000 },
    ] }
    const m = motoInfo(cfg, [], [], [{ id: 'l', fecha: '2026-11-20', km: 10450 }])
    expect(m.ratio).toBe(RATIO_BASE)
    expect(m.estados.map((e) => e.nivel)).toEqual(['pronto', 'vencida', 'ok'])
    const m2 = motoInfo(cfg, [], [], [{ id: 'l', fecha: '2026-11-20', km: 10600 }])
    expect(m2.estados[0].nivel).toBe('vencida')
    expect(m2.estados[0].falta).toBe(-100)
  })
})
