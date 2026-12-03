import { useState } from 'react'
import { addDays, cicloDe, fromISO, ingreso, toISO, type Descuento, type Pedido } from '../lib/engine'
import { clp, fechaLarga, hoyISO, MESES, num } from '../lib/format'
import type { Ctx } from '../App'
import { Icon } from '../components/Icon'
import { DescuentoFila, PedidoFila } from './Inicio'

type Periodo = 'dia' | 'semana' | 'mes' | 'ciclo'

function rango(p: Periodo, ancla: string, corte: number) {
  if (p === 'dia') return { desde: ancla, hasta: ancla, label: fechaLarga(ancla) }
  if (p === 'semana') {
    const w = (fromISO(ancla).getDay() + 6) % 7
    const desde = addDays(ancla, -w)
    const hasta = addDays(desde, 6)
    const a = fromISO(desde)
    const b = fromISO(hasta)
    return { desde, hasta, label: `${a.getDate()} ${MESES[a.getMonth()]} – ${b.getDate()} ${MESES[b.getMonth()]}` }
  }
  if (p === 'mes') {
    const d = fromISO(ancla)
    return { desde: toISO(new Date(d.getFullYear(), d.getMonth(), 1)), hasta: toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0)), label: `${MESES[d.getMonth()]} ${d.getFullYear()}` }
  }
  const c = cicloDe(ancla, corte)
  const a = fromISO(c.inicio)
  const b = fromISO(c.fin)
  return { desde: c.inicio, hasta: c.fin, label: `Ciclo ${a.getDate()} ${MESES[a.getMonth()]} – ${b.getDate()} ${MESES[b.getMonth()]}` }
}

export default function Pedidos({ datos, r, abrir }: Ctx) {
  const [periodo, setPeriodo] = useState<Periodo>('semana')
  const [ancla, setAncla] = useState(hoyISO())
  const [app, setApp] = useState<'all' | 'uber' | 'pya'>('all')
  const rg = rango(periodo, ancla, datos.config.diaCorte)
  const enRango = (x: { fecha: string; app: string }) => x.fecha >= rg.desde && x.fecha <= rg.hasta && (app === 'all' || x.app === app)
  const pedidos = datos.pedidos.filter(enRango)
  const descuentos = datos.descuentos.filter(enRango)

  const totDesc = descuentos.reduce((a, d) => a + d.monto, 0) + pedidos.reduce((a, p) => a + (p.descuento || 0), 0)
  const llego = pedidos.reduce((a, p) => a + ingreso(p), 0) - descuentos.reduce((a, d) => a + d.monto, 0)
  const neto = pedidos.reduce((a, p) => a + (r.asign[p.id]?.neto || 0), 0) - descuentos.reduce((a, d) => a + d.monto, 0)
  const km = pedidos.reduce((a, p) => a + p.km, 0)

  const mover = (d: number) => {
    const a = fromISO(ancla)
    if (periodo === 'dia') a.setDate(a.getDate() + d)
    else if (periodo === 'semana') a.setDate(a.getDate() + 7 * d)
    else a.setMonth(a.getMonth() + d)
    setAncla(toISO(a))
  }

  type Item = { k: string; p?: Pedido; d?: Descuento }
  const porDia: Record<string, Item[]> = {}
  for (const p of pedidos) (porDia[p.fecha] ||= []).push({ k: p.hora, p })
  for (const d of descuentos) (porDia[d.fecha] ||= []).push({ k: d.hora, d })
  const dias = Object.keys(porDia).sort().reverse()

  return (
    <div className="screen">
      <header className="top">
        <h1>Pedidos</h1>
      </header>
      <div className="tabs-seg" role="tablist">
        {(['dia', 'semana', 'mes', 'ciclo'] as Periodo[]).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={periodo === k} onClick={() => setPeriodo(k)}>
            {{ dia: 'Día', semana: 'Semana', mes: 'Mes', ciclo: 'Ciclo' }[k]}
          </button>
        ))}
      </div>
      <div className="period-nav">
        <button className="icon-btn" type="button" onClick={() => mover(-1)} aria-label="Anterior">
          <Icon n="left" size={18} />
        </button>
        <b>{rg.label}</b>
        <button className="icon-btn" type="button" onClick={() => mover(1)} aria-label="Siguiente">
          <Icon n="right" size={18} />
        </button>
      </div>
      <div className="chips">
        {(['all', 'uber', 'pya'] as const).map((k) => (
          <button key={k} type="button" className={'chip' + (app === k ? ' on' : '')} onClick={() => setApp(k)}>
            {{ all: 'Todas', uber: 'Uber Eats', pya: 'PedidosYa' }[k]}
          </button>
        ))}
      </div>

      <section className="panel" style={{ marginTop: 16 }}>
        <span className="muted small">Te llegó en el periodo</span>
        <div className="big-num">{clp(llego)}</div>
        <div className="stats">
          <div>
            <b>{clp(neto)}</b>
            <small>Sin bencina</small>
          </div>
          <div>
            <b>{pedidos.length}</b>
            <small>Pedidos</small>
          </div>
          <div>
            <b>{num(km, 1)} km</b>
            <small>Recorrido</small>
          </div>
          <div>
            <b className={totDesc ? 'neg' : ''}>{totDesc ? `−${clp(totDesc)}` : '$0'}</b>
            <small>Descuentos</small>
          </div>
        </div>
      </section>

      {dias.length ? (
        dias.map((f) => {
          const items = porDia[f].sort((a, b) => b.k.localeCompare(a.k))
          const total = items.reduce((a, x) => a + (x.p ? ingreso(x.p) : -(x.d?.monto || 0)), 0)
          return (
            <div key={f}>
              <div className="day-head">
                <b>{fechaLarga(f)}</b>
                <span className="muted">{clp(total)}</span>
              </div>
              <ul className="list">{items.map((x) => (x.p ? <PedidoFila key={x.p.id} p={x.p} r={r} abrir={abrir} /> : <DescuentoFila key={x.d!.id} d={x.d!} abrir={abrir} />))}</ul>
            </div>
          )
        })
      ) : (
        <p className="empty">Sin pedidos en este periodo.</p>
      )}
    </div>
  )
}
