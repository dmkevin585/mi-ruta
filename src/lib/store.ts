// Guardado en el teléfono (localStorage) + importar/exportar respaldo.
import { useSyncExternalStore } from 'react'
import { DEFAULT_CONFIG, type Config, type Descuento, type Movimiento, type Pedido, type Pcts } from './engine'
import type { Lectura } from './moto'

export interface Jornada {
  id: string
  inicio: number
  fin: number | null
}

export interface Datos {
  version: 2
  rev: number // revisión de los datos, para migraciones que corren una sola vez
  pedidos: Pedido[]
  descuentos: Descuento[] // descuentos sueltos (semanal de PedidosYa, del día en Uber)
  movimientos: Movimiento[]
  jornadas: Jornada[]
  lecturas: Lectura[] // kilometraje de la moto anotado a mano
  config: Config
  ultimoRespaldo: number | null
  avisos: Record<string, string> // aviso ocultado → fecha hasta la que no se muestra
}

// La clave no cambia entre versiones: así la app actualizada lee los datos que ya tenías.
const KEY = 'mi-ruta-v2'
export const REV = 3
const vacio = (): Datos => ({ version: 2, rev: REV, pedidos: [], descuentos: [], movimientos: [], jornadas: [], lecturas: [], config: structuredClone(DEFAULT_CONFIG), ultimoRespaldo: null, avisos: {} })

export function mergeConfig(entrada: Partial<Config> | undefined): Config {
  const d = structuredClone(DEFAULT_CONFIG)
  if (!entrada) return d
  // quita opciones que ya no existen (el impuesto automático de la versión 2.0)
  const { impuestoModo: _a, impuestoPct: _b, impuestoEnPropina: _c, metaSemanal: _d, ...c } = entrada as Partial<Config> & Record<string, unknown>
  return {
    ...d,
    ...c,
    fase1: { ...d.fase1, ...(c.fase1 || {}) },
    fase2: { ...d.fase2, ...(c.fase2 || {}) },
    mantenciones: Array.isArray(c.mantenciones) ? c.mantenciones : d.mantenciones,
  }
}

/** Completa con valores por defecto lo que falte (datos de versiones anteriores o respaldos). */
export function normalizar(j: Partial<Datos> & Record<string, unknown>): Datos {
  let pedidos: Pedido[] = Array.isArray(j.pedidos) ? j.pedidos : []
  let config = mergeConfig(j.config)
  if (typeof j.rev !== 'number' || j.rev < 3) {
    // 1) Los descuentos pasan a ser solo manuales: se quitan los que calculó el impuesto automático (existió desde el 2 dic 2026).
    const viejo = (j.config || {}) as Record<string, unknown>
    if (viejo.impuestoModo === 'auto') {
      const pct = typeof viejo.impuestoPct === 'number' ? viejo.impuestoPct : 15.25
      const enPropina = viejo.impuestoEnPropina === true
      pedidos = pedidos.map((p) => {
        const auto = Math.round((((p.monto || 0) + (p.bono || 0) + (enPropina ? p.propina || 0 : 0)) * pct) / 100)
        return p.fecha >= '2026-12-02' && p.descuento > 0 && p.descuento === auto ? { ...p, descuento: 0 } : p
      })
    }
    // 2) Nuevo reparto pedido por el usuario: 80% a la cuota hasta completarla, después 20% de adelanto y el resto equilibrado.
    config = { ...config, modoCuota: 'fijo', fase1: { ...DEFAULT_CONFIG.fase1 }, fase2: { ...DEFAULT_CONFIG.fase2 } }
  }
  return {
    version: 2,
    rev: REV,
    pedidos,
    descuentos: Array.isArray(j.descuentos) ? j.descuentos : [],
    movimientos: Array.isArray(j.movimientos) ? j.movimientos : [],
    jornadas: Array.isArray(j.jornadas) ? j.jornadas : [],
    lecturas: Array.isArray(j.lecturas) ? j.lecturas : [],
    config,
    ultimoRespaldo: typeof j.ultimoRespaldo === 'number' ? j.ultimoRespaldo : null,
    avisos: j.avisos && typeof j.avisos === 'object' ? (j.avisos as Record<string, string>) : {},
  }
}

function cargar(): Datos {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return vacio()
    const j = JSON.parse(raw)
    const d = normalizar(j)
    // si hubo migración, se guarda de inmediato para que corra una sola vez
    if (j.rev !== REV) localStorage.setItem(KEY, JSON.stringify(d))
    return d
  } catch {
    return vacio()
  }
}

let datos: Datos = cargar()
const subs = new Set<() => void>()

export function setDatos(fn: (d: Datos) => Datos) {
  datos = fn(datos)
  try {
    localStorage.setItem(KEY, JSON.stringify(datos))
  } catch {
    /* sin espacio o modo privado */
  }
  subs.forEach((s) => s())
}

export function useDatos() {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb)
      return () => subs.delete(cb)
    },
    () => datos,
  )
}

export const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

/** Pide al navegador que no borre los datos de la app cuando falte espacio. */
export function pedirAlmacenamientoPersistente() {
  try {
    navigator.storage?.persist?.().catch(() => {})
  } catch {
    /* navegador sin soporte */
  }
}

/* ---------- respaldo ---------- */
export function descargar(nombre: string, contenido: string, tipo: string) {
  const blob = new Blob([contenido], { type: tipo })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Respaldo con un toque: en el celular abre el menú de compartir (WhatsApp, Drive, correo…);
 * si no se puede, descarga el archivo. Devuelve false si la persona canceló.
 */
export async function compartirRespaldo(d: Datos, hoy: string): Promise<boolean> {
  const nombre = `mi-ruta-respaldo-${hoy}.json`
  const contenido = JSON.stringify({ ...d, exportado: new Date().toISOString() })
  try {
    const archivo = new File([contenido], nombre, { type: 'application/json' })
    if (navigator.canShare?.({ files: [archivo] })) {
      await navigator.share({ files: [archivo], title: 'Respaldo Mi Ruta', text: `Respaldo de Mi Ruta (${d.pedidos.length} pedidos)` })
      return true
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return false
  }
  descargar(nombre, contenido, 'application/json')
  return true
}

/* ---------- importar (JSON de esta app, de la versión anterior, o CSV) ---------- */
const pad = (n: string | number) => String(n).padStart(2, '0')
function normFecha(v: unknown): string | null {
  const s = String(v ?? '').trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`
  m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/)
  if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${pad(m[2])}-${pad(m[1])}`
  return null
}
function num(v: unknown): number {
  if (typeof v === 'number') return v
  let s = String(v ?? '').replace(/\$|\s/g, '')
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '')
  return parseFloat(s.replace(',', '.')) || 0
}
function pick(r: Record<string, unknown>, keys: string[]) {
  for (const k of Object.keys(r)) {
    const kk = k.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    if (keys.some((x) => kk === x || kk.includes(x))) return r[k]
  }
  return ''
}

export interface Importado {
  pedidos: Pedido[]
  descuentos?: Descuento[]
  movimientos?: Movimiento[]
  lecturas?: Lectura[]
  jornadas?: Jornada[]
  config?: Config
}

export function parsearImport(texto: string): Importado {
  const t = texto.trim()
  let filas: Record<string, unknown>[] = []
  let movimientos: Movimiento[] | undefined
  let config: Config | undefined
  let lecturas: Lectura[] | undefined
  let jornadas: Jornada[] | undefined
  let descuentos: Descuento[] | undefined
  if (/^[[{]/.test(t)) {
    const j = JSON.parse(t)
    if (Array.isArray(j)) filas = j
    else {
      filas = j.pedidos || j.orders || j.data || []
      const mv = j.movimientos || j.moves
      if (Array.isArray(mv))
        movimientos = mv.map((m: Record<string, unknown>) => ({
          id: String(m.id || nuevoId()),
          tipo: (m.tipo as Movimiento['tipo']) || 'gasto',
          bolsillo: (m.bolsillo || m.bucket) as Movimiento['bolsillo'],
          monto: num(m.monto),
          litros: m.litros ? num(m.litros) : undefined,
          odometro: m.odometro ? num(m.odometro) : undefined,
          fecha: normFecha(m.fecha) || '',
          nota: String(m.nota || ''),
        })).filter((m: Movimiento) => m.fecha)
      if (Array.isArray(j.descuentos))
        descuentos = j.descuentos
          .filter((d: Descuento) => d && normFecha(d.fecha) && num(d.monto) > 0)
          .map((d: Descuento) => ({ id: String(d.id || nuevoId()), app: d.app === 'uber' ? 'uber' : 'pya', monto: num(d.monto), fecha: normFecha(d.fecha) as string, hora: d.hora || '12:00', nota: String(d.nota || '') }))
      if (Array.isArray(j.lecturas)) lecturas = j.lecturas.filter((l: Lectura) => l && normFecha(l.fecha) && num(l.km) > 0)
      if (Array.isArray(j.jornadas)) jornadas = j.jornadas.filter((x: Jornada) => x && typeof x.inicio === 'number')
      const c = j.config || j.cfg
      if (c && c.fase1) config = mergeConfig(c)
      else if (c && c.p1) config = mergeConfig({ cuota: c.cuota, diaCorte: c.corte, costoKm: c.cpk })
    }
  } else {
    const lineas = t.split(/\r?\n/).filter(Boolean)
    const sep = (lineas[0].match(/;/g) || []).length > (lineas[0].match(/,/g) || []).length ? ';' : ','
    const cab = lineas[0].split(sep).map((h) => h.trim().toLowerCase().replace(/"/g, ''))
    filas = lineas.slice(1).map((l) => {
      const c = l.split(sep)
      return Object.fromEntries(cab.map((h, i) => [h, (c[i] || '').replace(/"/g, '').trim()]))
    })
  }
  const pedidos: Pedido[] = []
  filas.forEach((r, i) => {
    if (!r || typeof r !== 'object') return
    const f = pick(r, ['fecha', 'date', 'dia'])
    let h = String(pick(r, ['hora', 'time']) || '')
    if (!h && /T\d{2}:\d{2}/.test(String(f))) h = String(f).split('T')[1].slice(0, 5)
    const fecha = normFecha(f)
    if (!fecha) return
    const app = String(pick(r, ['plataforma', 'app', 'empresa', 'origen', 'platform', 'servicio'])).toLowerCase()
    const hm = h.match(/(\d{1,2}):(\d{2})/)
    pedidos.push({
      id: typeof r.id === 'string' && r.id ? r.id : nuevoId() + i,
      app: app.includes('uber') ? 'uber' : 'pya',
      monto: num(pick(r, ['monto', 'total', 'ganancia', 'precio', 'valor', 'amount'])),
      propina: num(pick(r, ['propina', 'tip'])),
      bono: num(pick(r, ['bono', 'bonus', 'incentivo'])),
      descuento: num(pick(r, ['descuento', 'desc', 'comision'])),
      km: num(pick(r, ['km', 'kilometr', 'distancia'])),
      minutos: num(pick(r, ['minutos', 'tiempo', 'min', 'duracion'])),
      fecha,
      hora: hm ? `${pad(hm[1])}:${hm[2]}` : '12:00',
    })
  })
  return { pedidos, descuentos, movimientos, lecturas, jornadas, config }
}

export const sumaPcts = (p: Pcts) => p.cuota + p.personal + p.mant + p.ahorro + p.inv
