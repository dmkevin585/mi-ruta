// La moto: kilometraje, rendimiento y mantenciones por km.
// Las lecturas del odómetro vienen de las cargas de bencina (campo odometro) o se anotan a mano.
import type { Config, Mantencion, Movimiento, Pedido } from './engine'

export interface Lectura {
  id: string
  fecha: string
  km: number
}

/** Por cada km de pedido se recorre más (ir al local, volver). Se usa mientras no hay dos lecturas. */
export const RATIO_BASE = 1.3

export type NivelMantencion = 'sin' | 'ok' | 'pronto' | 'vencida'
export interface EstadoMantencion extends Mantencion {
  proximo: number | null
  falta: number | null
  nivel: NivelMantencion
}

function estado(m: Mantencion, actual: number | null): EstadoMantencion {
  if (m.ultimoKm == null || actual == null) return { ...m, proximo: null, falta: null, nivel: 'sin' }
  const proximo = m.ultimoKm + m.cadaKm
  const falta = proximo - actual
  const nivel: NivelMantencion = falta <= 0 ? 'vencida' : falta <= Math.max(100, m.cadaKm * 0.15) ? 'pronto' : 'ok'
  return { ...m, proximo, falta, nivel }
}

export function motoInfo(cfg: Config, pedidos: Pedido[], movs: Movimiento[], lecturas: Lectura[]) {
  const ls = [
    ...lecturas.map((l) => ({ fecha: l.fecha, km: l.km })),
    ...movs.filter((m) => m.tipo === 'bencina' && m.odometro).map((m) => ({ fecha: m.fecha, km: m.odometro as number })),
  ]
    .filter((l) => l.km > 0)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.km - b.km)

  if (!ls.length) {
    return { actual: null, ultima: null, ratio: RATIO_BASE, kmPorLitro: null, costoKmReal: null, kmReales: 0, lecturas: 0, estados: cfg.mantenciones.map((m) => estado(m, null)) }
  }
  const primera = ls[0]
  const ultima = ls[ls.length - 1]
  const kmReales = ultima.km - primera.km
  const kmPedidos = pedidos.filter((p) => p.fecha > primera.fecha && p.fecha <= ultima.fecha).reduce((a, p) => a + (p.km || 0), 0)
  let ratio = RATIO_BASE
  if (kmReales > 0 && kmPedidos >= 20) {
    const r = kmReales / kmPedidos
    if (r >= 1 && r <= 4) ratio = r
  }
  // la bencina cargada entre la primera y la última lectura es la que se gastó en esos km
  const cargas = movs.filter((m) => m.tipo === 'bencina' && m.fecha >= primera.fecha && m.fecha < ultima.fecha)
  const litros = cargas.reduce((a, m) => a + (m.litros || 0), 0)
  const plata = cargas.reduce((a, m) => a + m.monto, 0)
  const despues = pedidos.filter((p) => p.fecha > ultima.fecha).reduce((a, p) => a + (p.km || 0), 0)
  const actual = Math.round(ultima.km + despues * ratio)
  return {
    actual,
    ultima,
    ratio,
    kmPorLitro: kmReales > 0 && litros > 0 ? kmReales / litros : null,
    costoKmReal: kmReales > 0 && plata > 0 ? plata / kmReales : null,
    kmReales,
    lecturas: ls.length,
    estados: cfg.mantenciones.map((m) => estado(m, actual)),
  }
}

export type MotoInfo = ReturnType<typeof motoInfo>
