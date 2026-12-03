import { useState } from 'react'
import { BOLSILLOS, COLOR_BENCINA, addDays, cicloActual, cicloDe, costoKm, daysBetween, ingreso, semanasCiclo, type Descuento, type Pedido } from '../lib/engine'
import { clp, DIAS, fechaCorta, hoyISO, mesDe, num } from '../lib/format'
import type { Ctx } from '../App'
import { Icon } from '../components/Icon'

function stats(ps: Pedido[], ds: Descuento[]) {
  const desc = ds.reduce((a, d) => a + d.monto, 0)
  const ing = ps.reduce((a, p) => a + ingreso(p), 0) - desc
  const km = ps.reduce((a, p) => a + p.km, 0)
  const min = ps.reduce((a, p) => a + p.minutos, 0)
  const prop = ps.reduce((a, p) => a + p.propina, 0)
  const descTotal = desc + ps.reduce((a, p) => a + (p.descuento || 0), 0)
  // para comparar apps se usa lo generado antes de descuentos (PedidosYa descuenta una vez a la semana y Uber el mismo día)
  const bruto = ps.reduce((a, p) => a + (p.monto || 0) + (p.propina || 0) + (p.bono || 0), 0)
  return {
    n: ps.length,
    ing,
    km,
    min,
    prop,
    descTotal,
    porPedido: ps.length ? ing / ps.length : 0,
    porHora: min ? ing / (min / 60) : 0,
    brutoPedido: ps.length ? bruto / ps.length : 0,
    brutoKm: km ? bruto / km : 0,
    brutoHora: min ? bruto / (min / 60) : 0,
  }
}

const COLORES = [
  { k: 'cuota', n: 'Cuota', c: BOLSILLOS[0].color },
  { k: 'personal', n: 'Para ti', c: BOLSILLOS[1].color },
  { k: 'ahorro', n: 'Ahorro', c: BOLSILLOS[3].color },
  { k: 'inv', n: 'Inversión', c: BOLSILLOS[4].color },
  { k: 'mant', n: 'Mantención', c: BOLSILLOS[2].color },
  { k: 'bencina', n: 'Bencina', c: COLOR_BENCINA },
] as const

export default function Resumen({ datos, r }: Ctx) {
  const cfg = datos.config
  const [ancla, setAncla] = useState(hoyISO())
  const c = cicloDe(ancla, cfg.diaCorte)
  const C = r.ciclos[c.inicio] || cicloActual(cfg, r, ancla)
  const semanas = semanasCiclo(C, datos.pedidos, r, datos.descuentos)
  const max = Math.max(1, ...semanas.map((s) => s.ingreso))
  const enCiclo = (x: { fecha: string }) => x.fecha >= C.inicio && x.fecha <= C.fin
  const ps = datos.pedidos.filter(enCiclo)
  const ds = datos.descuentos.filter(enCiclo)
  const st = stats(ps, ds)

  // comparación justa: si el ciclo va a la mitad, se compara con los mismos días del ciclo anterior
  const anterior = r.ciclos[cicloDe(addDays(C.inicio, -1), cfg.diaCorte).inicio]
  const hoy = hoyISO()
  const diasCiclo = hoy >= C.inicio && hoy <= C.fin ? daysBetween(C.inicio, hoy) : null
  let cambio: number | null = null
  if (anterior && (diasCiclo === null || diasCiclo >= 6)) {
    const hasta = diasCiclo === null ? anterior.fin : addDays(anterior.inicio, diasCiclo)
    const enAnt = (x: { fecha: string }) => x.fecha >= anterior.inicio && x.fecha <= hasta
    const ingAnt = stats(datos.pedidos.filter(enAnt), datos.descuentos.filter(enAnt)).ing
    if (ingAnt > 0) cambio = (st.ing - ingAnt) / ingAnt
  }

  const anio = C.inicio.slice(0, 4)
  const pedAnio = datos.pedidos.filter((p) => p.fecha.startsWith(anio))
  const desAnio = datos.descuentos.filter((d) => d.fecha.startsWith(anio))
  const descApp = (app: 'uber' | 'pya') => pedAnio.filter((p) => p.app === app).reduce((a, p) => a + (p.descuento || 0), 0) + desAnio.filter((d) => d.app === app).reduce((a, d) => a + d.monto, 0)
  const descUber = descApp('uber')
  const descPya = descApp('pya')
  const brutoAnio = pedAnio.reduce((a, p) => a + (p.monto || 0) + (p.bono || 0) + (p.propina || 0), 0)

  const u = stats(ps.filter((p) => p.app === 'uber'), ds.filter((d) => d.app === 'uber'))
  const y = stats(ps.filter((p) => p.app === 'pya'), ds.filter((d) => d.app === 'pya'))
  const horasJornada = datos.jornadas
    .filter((j) => {
      const d = new Date(j.inicio)
      const f = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      return f >= C.inicio && f <= C.fin
    })
    .reduce((a, j) => a + ((j.fin || Date.now()) - j.inicio) / 36e5, 0)

  // franjas de 2 horas
  const franjas: Record<number, { n: number; s: number }> = {}
  for (const p of ps) {
    const h = Math.floor(parseInt(p.hora) / 2) * 2
    franjas[h] ||= { n: 0, s: 0 }
    franjas[h].n++
    franjas[h].s += ingreso(p)
  }
  const fk = Object.keys(franjas).map(Number).sort((a, b) => a - b)
  const fmax = Math.max(1, ...fk.map((k) => franjas[k].s / franjas[k].n))

  // días de la semana
  const dias: Record<number, { s: number; d: Set<string> }> = {}
  for (const p of ps) {
    const d = new Date(p.fecha + 'T12:00').getDay()
    dias[d] ||= { s: 0, d: new Set() }
    dias[d].s += ingreso(p)
    dias[d].d.add(p.fecha)
  }

  const consejos: string[] = []
  if (u.n >= 3 && y.n >= 3) {
    const [m, o, nm, no] = u.brutoKm >= y.brutoKm ? [u, y, 'Uber Eats', 'PedidosYa'] : [y, u, 'PedidosYa', 'Uber Eats']
    consejos.push(`${nm} te paga más por km (${clp(m.brutoKm)} contra ${clp(o.brutoKm)} en ${no}). Si te llegan dos pedidos a la vez, prioriza ${nm}.`)
  }
  const buenas = fk.filter((k) => franjas[k].n >= 3)
  if (buenas.length >= 2) {
    const b = buenas.reduce((a, k) => (franjas[k].s / franjas[k].n > franjas[a].s / franjas[a].n ? k : a))
    consejos.push(`Tu mejor franja es de ${b} a ${b + 2} h: ${clp(franjas[b].s / franjas[b].n)} por pedido.`)
  }
  if (st.km) {
    const lim = st.brutoKm * 0.6
    const malos = ps.filter((p) => p.km && (p.monto + p.propina + p.bono) / p.km < lim).length
    if (malos) consejos.push(`${malos} de ${st.n} pedidos pagaron menos de ${clp(lim)} por km. Úsalo como regla para rechazar viajes largos y mal pagados.`)
  }
  const ck = costoKm(cfg, datos.pedidos, datos.movimientos)
  if (cfg.costoKmModo === 'fijo' && ck.real && ck.real > cfg.costoKm * 1.15) consejos.push(`Tu bencina real cuesta ${clp(ck.real)} por km y tienes fijo ${clp(cfg.costoKm)}. Cámbialo a automático en Ajustes para apartar lo justo.`)
  if (C.listaEl) consejos.push(`Cuota lista el ${fechaCorta(C.listaEl)}. Desde ahí, solo el ${cfg.fase2.cuota}% adelanta la próxima y el resto se reparte entre tus bolsillos.`)

  return (
    <div className="screen">
      <header className="top">
        <h1>Resumen</h1>
      </header>
      <div className="period-nav">
        <button className="icon-btn" type="button" onClick={() => setAncla(addDays(c.inicio, -1))} aria-label="Ciclo anterior">
          <Icon n="left" size={18} />
        </button>
        <b>
          {mesDe(C.inicio)[0].toUpperCase() + mesDe(C.inicio).slice(1)} · {fechaCorta(C.inicio)} – {fechaCorta(C.fin)}
        </b>
        <button className="icon-btn" type="button" onClick={() => setAncla(addDays(c.fin, 1))} aria-label="Ciclo siguiente">
          <Icon n="right" size={18} />
        </button>
      </div>

      <div className="stat-grid">
        <div className="panel stat">
          <small>Te llegó</small>
          <b>{clp(st.ing)}</b>
          {cambio !== null && (
            <small className={cambio >= 0 ? 'up' : 'down'}>
              {cambio >= 0 ? '▲' : '▼'} {num(Math.abs(cambio) * 100)}% vs {diasCiclo === null ? '' : 'mismos días de '}
              {mesDe(anterior!.inicio)}
            </small>
          )}
        </div>
        <div className="panel stat">
          <small>Por día trabajado</small>
          <b>{C.dias.length ? clp(st.ing / C.dias.length) : '—'}</b>
        </div>
        <div className="panel stat">
          <small>Por pedido</small>
          <b>{clp(st.porPedido)}</b>
        </div>
        <div className="panel stat">
          <small>{horasJornada > 0.2 ? 'Por hora conectado' : 'Por hora en pedido'}</small>
          <b>{horasJornada > 0.2 ? clp(st.ing / horasJornada) : st.min ? clp(st.porHora) : '—'}</b>
        </div>
      </div>

      <section className="group">
        <div className="group-head">
          <h3>Cómo se repartió cada semana</h3>
        </div>
        <div className="panel">
          <span className="caption">Primero se junta la cuota; cuando está lista, crecen tus otros bolsillos.</span>
          <div className="weeks">
            {semanas.map((s) => {
              const val: Record<string, number> = { cuota: s.cuota + s.adelanto, personal: s.personal, ahorro: s.ahorro, inv: s.inv, mant: s.mant, bencina: s.bencina }
              return (
                <div key={s.n} className="week">
                  <div className="week-label">
                    <b>Semana {s.n}</b>
                    <small className="muted">
                      {fechaCorta(s.desde)} – {fechaCorta(s.hasta)}
                    </small>
                  </div>
                  <div className="week-bar" style={{ width: Math.max(4, (Math.max(0, s.ingreso) / max) * 100) + '%' }}>
                    {s.ingreso > 0 ? COLORES.filter((x) => val[x.k] > 0.5).map((x) => <i key={x.k} title={`${x.n}: ${clp(val[x.k])}`} style={{ flex: val[x.k], background: x.c }} />) : <i style={{ flex: 1, background: 'var(--line)' }} />}
                  </div>
                  <div className="week-nums">
                    <b className="money">{clp(s.ingreso)}</b>
                    <small className="muted">{s.pedidos ? `para ti ${clp(s.personal)}` : 'sin pedidos'}</small>
                  </div>
                </div>
              )
            })}
          </div>
          <div className="legend">
            {COLORES.map((x) => (
              <span key={x.k}>
                <i style={{ background: x.c }} />
                {x.n}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="group">
        <div className="group-head">
          <h3>Descuentos en {anio}</h3>
          <span className="money">{clp(descUber + descPya)}</span>
        </div>
        <div className="panel">
          <div className="stats" style={{ marginTop: 0, paddingTop: 0, borderTop: 0, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <div>
              <b>{clp(descPya)}</b>
              <small>PedidosYa</small>
            </div>
            <div>
              <b>{clp(descUber)}</b>
              <small>Uber Eats</small>
            </div>
          </div>
          <span className="caption">
            {descUber + descPya > 0
              ? `Es el ${num(brutoAnio ? ((descUber + descPya) / brutoAnio) * 100 : 0, 1)}% de lo que generaste. La retención de impuesto paga tus cotizaciones y parte puede volverte en la Operación Renta de abril.`
              : 'Cuando anotes descuentos (el semanal de PedidosYa o el del día en Uber) verás aquí el total del año.'}
          </span>
        </div>
      </section>

      <section className="group">
        <div className="group-head">
          <h3>Uber Eats vs PedidosYa</h3>
        </div>
        <div className="panel">
          <table className="cmp">
            <thead>
              <tr>
                <th />
                <th>Uber</th>
                <th>PedidosYa</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ['Pedidos', (x: typeof u) => String(x.n)],
                  ['Te llegó', (x: typeof u) => clp(x.ing)],
                  ['Descuentos', (x: typeof u) => (x.descTotal ? `−${clp(x.descTotal)}` : '$0')],
                  ['Por pedido', (x: typeof u) => clp(x.brutoPedido)],
                  ['Por km', (x: typeof u) => clp(x.brutoKm)],
                  ['Por hora', (x: typeof u) => clp(x.brutoHora)],
                  ['Km promedio', (x: typeof u) => (x.n ? num(x.km / x.n, 1) : '—')],
                  ['Propinas', (x: typeof u) => clp(x.prop)],
                ] as const
              ).map(([l, f]) => (
                <tr key={l}>
                  <td>{l}</td>
                  <td>{f(u)}</td>
                  <td>{f(y)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <span className="caption">Por pedido, km y hora se calculan antes de descuentos, para comparar parejo las dos apps.</span>
        </div>
      </section>

      <section className="group">
        <div className="group-head">
          <h3>Mejores horarios</h3>
          <span className="muted small">promedio por pedido</span>
        </div>
        <div className="panel">
          {fk.length ? (
            fk.map((k) => (
              <div key={k} className="hbar">
                <span>
                  {k}–{k + 2} h
                </span>
                <span className="track">
                  <i style={{ width: (franjas[k].s / franjas[k].n / fmax) * 100 + '%' }} />
                </span>
                <span className="money small">
                  {clp(franjas[k].s / franjas[k].n)} <small className="muted">· {franjas[k].n}</small>
                </span>
              </div>
            ))
          ) : (
            <p className="empty">Sin datos todavía.</p>
          )}
          {Object.keys(dias).length > 0 && (
            <>
              <span className="caption" style={{ marginTop: 10 }}>
                Promedio por día de la semana
              </span>
              <div className="chips">
                {[1, 2, 3, 4, 5, 6, 0]
                  .filter((d) => dias[d])
                  .map((d) => (
                    <span key={d} className="chip static">
                      {DIAS[d]} <b>{clp(dias[d].s / dias[d].d.size)}</b>
                    </span>
                  ))}
              </div>
            </>
          )}
        </div>
      </section>

      <section className="group">
        <div className="group-head">
          <h3>Lo que dicen tus números</h3>
        </div>
        <div className="panel">
          {consejos.length ? (
            <ul className="tips">
              {consejos.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          ) : (
            <p className="empty">Registra algunos pedidos más para ver consejos.</p>
          )}
        </div>
      </section>
    </div>
  )
}
