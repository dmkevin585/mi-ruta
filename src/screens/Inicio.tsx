import { useEffect, useState } from 'react'
import { BOLSILLOS, COLOR_BENCINA, addDays, cicloActual, cicloDe, cuotaPorPagar, daysBetween, fromISO, ingreso, pctHoy, proyeccion, toISO, type BolsilloKey, type Descuento, type Pedido } from '../lib/engine'
import { compartirRespaldo, nuevoId, setDatos } from '../lib/store'
import { clp, duracion, fechaCorta, fechaLarga, hoyISO, mesDe, num } from '../lib/format'
import { toast, type Ctx } from '../App'
import { Icon } from '../components/Icon'
import { textoMantencion } from '../components/MotoSheet'

export function PedidoFila({ p, r, abrir, conFecha }: { p: Pedido; r: Ctx['r']; abrir: Ctx['abrir']; conFecha?: boolean }) {
  const a = r.asign[p.id]
  return (
    <li>
      <button className="li" type="button" onClick={() => abrir({ tipo: 'pedido', pedido: p })}>
        <span className={'avatar ' + p.app}>{p.app === 'uber' ? 'U' : 'PY'}</span>
        <span className="li-main">
          <b>{p.app === 'uber' ? 'Uber Eats' : 'PedidosYa'}</b>
          <small>
            {conFecha ? fechaCorta(p.fecha) + ' · ' : ''}
            {p.hora} · {num(p.km, 1)} km{p.minutos ? ` · ${num(p.minutos)} min` : ''}
            {p.propina ? ` · propina ${clp(p.propina)}` : ''}
          </small>
        </span>
        <span className="li-end">
          +{clp(ingreso(p))}
          {a && <small>{a.fase === 1 ? `${Math.round(a.pctCuota)}% a cuota` : 'cuota lista'}</small>}
        </span>
      </button>
    </li>
  )
}

export function DescuentoFila({ d, abrir, conFecha }: { d: Descuento; abrir: Ctx['abrir']; conFecha?: boolean }) {
  return (
    <li>
      <button className="li" type="button" onClick={() => abrir({ tipo: 'descuento', editar: d })}>
        <span className="avatar desc">−</span>
        <span className="li-main">
          <b>Descuento {d.app === 'uber' ? 'Uber Eats' : 'PedidosYa'}</b>
          <small>
            {conFecha ? fechaCorta(d.fecha) + ' · ' : ''}
            {d.hora}
            {d.nota ? ` · ${d.nota}` : ''}
          </small>
        </span>
        <span className="li-end neg">−{clp(d.monto)}</span>
      </button>
    </li>
  )
}

/** Se vuelve a dibujar cada 30 s mientras hay una jornada activa, para el contador en vivo. */
function useAhora(activo: boolean) {
  const [ahora, setAhora] = useState(Date.now())
  useEffect(() => {
    if (!activo) return
    const t = setInterval(() => setAhora(Date.now()), 30000)
    return () => clearInterval(t)
  }, [activo])
  return ahora
}

type Aviso = { id: string; color: string; titulo: string; texto?: string; accion: { t: string; fn: () => void }; cerrar?: () => void }

export default function Inicio({ datos, r, m, abrir, instalar }: Ctx) {
  const cfg = datos.config
  const hoy = hoyISO()
  const C = cicloActual(cfg, r, hoy)
  const lista = C.pagado >= cfg.cuota - 0.5 && cfg.cuota > 0
  const pct = cfg.cuota ? Math.min(1, Math.max(0, C.pagado) / cfg.cuota) : 0
  const ph = pctHoy(cfg, r, hoy)
  const pr = proyeccion(cfg, r, datos.pedidos, hoy, datos.descuentos)
  const saldoTotal = Object.values(r.saldos).reduce((a, b) => a + b, 0)
  const activa = datos.jornadas.find((j) => !j.fin)
  const ahora = useAhora(!!activa)

  // semana actual (lunes a domingo)
  const lunes = addDays(hoy, -((fromISO(hoy).getDay() + 6) % 7))
  const semana = datos.pedidos.filter((p) => p.fecha >= lunes && p.fecha <= hoy)
  const descSemana = datos.descuentos.filter((d) => d.fecha >= lunes && d.fecha <= hoy)
  const ingSemana = semana.reduce((a, p) => a + ingreso(p), 0) - descSemana.reduce((a, d) => a + d.monto, 0)
  const diasSemana = new Set(semana.map((p) => p.fecha)).size
  const hoyPedidos = semana.filter((p) => p.fecha === hoy)
  const ingHoy = hoyPedidos.reduce((a, p) => a + ingreso(p), 0) - descSemana.filter((d) => d.fecha === hoy).reduce((a, d) => a + d.monto, 0)

  // a dónde fue la plata de la semana
  const va = { cuota: 0, personal: 0, ahorro: 0, inv: 0, mant: 0, bencina: 0 }
  for (const a of [...semana.map((p) => r.asign[p.id]), ...descSemana.map((d) => r.asignDesc[d.id])]) {
    if (!a) continue
    va.cuota += a.cuota + a.adelanto
    va.personal += a.personal
    va.ahorro += a.ahorro
    va.inv += a.inv
    va.mant += a.mant
    va.bencina += a.bencina
  }
  const partesSemana = [
    { n: 'Cuota', v: va.cuota, c: BOLSILLOS[0].color },
    { n: 'Para ti', v: va.personal, c: BOLSILLOS[1].color },
    { n: 'Ahorro', v: va.ahorro, c: BOLSILLOS[3].color },
    { n: 'Inversión', v: va.inv, c: BOLSILLOS[4].color },
    { n: 'Mantención', v: va.mant, c: BOLSILLOS[2].color },
    { n: 'Bencina', v: va.bencina, c: COLOR_BENCINA },
  ]
  const hayPartes = partesSemana.some((x) => x.v > 0.5)

  type Item = { k: string; fecha: string; p?: Pedido; d?: Descuento }
  const actividad: Item[] = [
    ...datos.pedidos.map((p) => ({ k: p.fecha + p.hora, fecha: p.fecha, p })),
    ...datos.descuentos.map((d) => ({ k: d.fecha + d.hora, fecha: d.fecha, d })),
  ]
    .sort((a, b) => b.k.localeCompare(a.k))
    .slice(0, 6)

  // jornada en vivo: pedidos desde que empezó
  let enJornada = { n: 0, ing: 0, ms: 0 }
  if (activa) {
    const d = new Date(activa.inicio)
    const desde = `${toISO(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    const ps = datos.pedidos.filter((p) => `${p.fecha}T${p.hora}` >= desde)
    enJornada = { n: ps.length, ing: ps.reduce((a, p) => a + ingreso(p), 0), ms: ahora - activa.inicio }
  }

  const jornada = () => {
    if (activa) {
      setDatos((d) => ({ ...d, jornadas: d.jornadas.map((j) => (j.id === activa.id ? { ...j, fin: Date.now() } : j)) }))
      toast(`Jornada terminada · ${duracion(Date.now() - activa.inicio)} · ${clp(enJornada.ing)}`)
    } else {
      setDatos((d) => ({ ...d, jornadas: [...d.jornadas, { id: nuevoId(), inicio: Date.now(), fin: null }] }))
      toast('Jornada iniciada')
    }
  }

  const ocultar = (id: string, dias: number) => setDatos((d) => ({ ...d, avisos: { ...d.avisos, [id]: addDays(hoy, dias) } }))
  const visible = (id: string) => !datos.avisos[id] || datos.avisos[id] <= hoy

  /* ---------- pendientes ---------- */
  const avisos: Aviso[] = []
  const cp = cuotaPorPagar(cfg, r, datos.pedidos, datos.movimientos, hoy)
  if (cp && visible('cuota-' + cp.ciclo))
    avisos.push({
      id: 'cuota',
      color: 'var(--ink)',
      titulo: `Pagar la cuota del ${fechaCorta(cp.ciclo)}`,
      texto: `Juntaste ${clp(Math.max(0, cp.juntado))} en ${mesDe(cicloDe(addDays(cp.ciclo, -1), cfg.diaCorte).inicio)}`,
      accion: { t: 'Ya la pagué', fn: () => abrir({ tipo: 'mov', mov: 'cuota', monto: Math.min(cfg.cuota, Math.max(0, cp.saldo)) || cfg.cuota }) },
      cerrar: () => ocultar('cuota-' + cp.ciclo, 1),
    })
  const urgente = m.estados.filter((e) => e.nivel === 'vencida' || e.nivel === 'pronto').sort((a, b) => (a.falta ?? 0) - (b.falta ?? 0))[0]
  if (urgente && visible('mant-' + urgente.id))
    avisos.push({
      id: 'mant',
      color: urgente.nivel === 'vencida' ? 'var(--bad)' : 'var(--warn)',
      titulo: urgente.nombre,
      texto: textoMantencion(urgente),
      accion: { t: 'Ver', fn: () => abrir({ tipo: 'moto' }) },
      cerrar: () => ocultar('mant-' + urgente.id, 2),
    })
  const diasSinRespaldo = datos.ultimoRespaldo ? Math.floor((Date.now() - datos.ultimoRespaldo) / 864e5) : null
  if (datos.pedidos.length >= 5 && (diasSinRespaldo === null || diasSinRespaldo >= 7) && visible('respaldo'))
    avisos.push({
      id: 'respaldo',
      color: 'var(--accent)',
      titulo: diasSinRespaldo === null ? 'Respalda tus datos' : `${diasSinRespaldo} días sin respaldo`,
      texto: `${datos.pedidos.length} pedidos viven solo en este celular`,
      accion: {
        t: 'Respaldar',
        fn: async () => {
          if (await compartirRespaldo(datos, hoy)) {
            setDatos((d) => ({ ...d, ultimoRespaldo: Date.now() }))
            toast('Respaldo listo')
          }
        },
      },
      cerrar: () => ocultar('respaldo', 3),
    })
  if (instalar && visible('instalar'))
    avisos.push({
      id: 'instalar',
      color: 'var(--mut-2)',
      titulo: 'Instalar en tu pantalla de inicio',
      texto: 'Se abre como app y funciona sin internet',
      accion: { t: 'Instalar', fn: () => void instalar() },
      cerrar: () => ocultar('instalar', 7),
    })

  let estado: string
  const falta = clp(cfg.cuota - Math.max(0, C.pagado))
  if (lista) estado = C.listaEl && C.listaEl !== C.inicio ? `Lista el ${fechaCorta(C.listaEl)} · llevas ${clp(C.adelanto)} adelantados para la próxima` : 'Cubierta con el adelanto del mes anterior'
  else if (pr.estimado || !pr.cuotaLista) estado = `Faltan ${falta}`
  else if (pr.alcanza) estado = `Faltan ${falta} · a tu ritmo, lista aprox. el ${fechaCorta(pr.cuotaLista)}`
  else estado = `Faltan ${falta} · a este ritmo no alcanza antes del ${fechaCorta(C.fin)}`

  const masUrgente = m.estados.filter((e) => e.nivel !== 'sin').sort((a, b) => (a.falta ?? 0) - (b.falta ?? 0))[0]
  const bolsillos: { key: BolsilloKey | 'bencina'; nombre: string; color: string; desc: string }[] = [
    ...BOLSILLOS.slice(1),
    { key: 'bencina', nombre: 'Bencina', color: COLOR_BENCINA, desc: 'Se aparta por cada km' },
  ]
  const mes = mesDe(C.inicio)

  return (
    <div className="screen">
      <header className="topbar">
        <span className="brand">
          <span className="brand-mark">
            <i />
          </span>
          Mi Ruta
        </span>
        <button className={'chip jornada' + (activa ? ' on' : '')} type="button" onClick={jornada}>
          <Icon n={activa ? 'stop' : 'play'} size={13} />
          {activa ? 'Terminar jornada' : 'Iniciar jornada'}
        </button>
      </header>

      <section className="balance">
        <span className="label">Saldo en tus bolsillos</span>
        <div className="balance-num">{clp(saldoTotal)}</div>
        <div className="balance-sub">
          Libre para gastar <b>{clp(r.saldos.personal)}</b>
        </div>
        <div className="inline-stats">
          <div>
            <span>Hoy</span>
            <b>{clp(ingHoy)}</b>
          </div>
          <div>
            <span>Pedidos hoy</span>
            <b>{hoyPedidos.length}</b>
          </div>
          <div>
            <span>{mes[0].toUpperCase() + mes.slice(1)}</span>
            <b>{clp(C.ingreso)}</b>
          </div>
        </div>
      </section>

      <nav className="quick" aria-label="Acciones rápidas">
        <button type="button" onClick={() => abrir({ tipo: 'pedido' })}>
          <span>
            <Icon n="plus" />
          </span>
          Pedido
        </button>
        <button type="button" onClick={() => abrir({ tipo: 'descuento' })}>
          <span>
            <Icon n="minus" />
          </span>
          Descuento
        </button>
        <button type="button" onClick={() => abrir({ tipo: 'mov', mov: 'bencina' })}>
          <span>
            <Icon n="fuel" />
          </span>
          Bencina
        </button>
        <button type="button" onClick={() => abrir({ tipo: 'mov', mov: 'gasto' })}>
          <span>
            <Icon n="wallet" />
          </span>
          Gasto
        </button>
        <button type="button" onClick={() => abrir({ tipo: 'mov', mov: 'cuota', monto: Math.min(cfg.cuota, Math.max(0, r.saldos.cuota)) || undefined })}>
          <span>
            <Icon n="bike" />
          </span>
          Cuota
        </button>
      </nav>

      {activa && (
        <section className="live">
          <span className="live-dot" aria-hidden="true" />
          <div className="grow">
            <b>En jornada · {duracion(enJornada.ms)}</b>
            <small>
              {enJornada.n} {enJornada.n === 1 ? 'pedido' : 'pedidos'} · {clp(enJornada.ing)}
              {enJornada.ms > 15 * 6e4 && ` · ${clp(enJornada.ing / (enJornada.ms / 36e5))}/h`}
            </small>
          </div>
          <button className="btn sm" type="button" onClick={jornada}>
            Terminar
          </button>
        </section>
      )}

      {avisos.length > 0 && (
        <section className="group" aria-label="Pendientes">
          <div className="group-head">
            <h3>Pendientes</h3>
          </div>
          <ul className="list">
            {avisos.map((a) => (
              <li key={a.id}>
                <div className="aviso">
                  <span className="aviso-dot" style={{ ['--c' as string]: a.color }} />
                  <div>
                    <b>{a.titulo}</b>
                    {a.texto && <small>{a.texto}</small>}
                  </div>
                  <div className="aviso-acc">
                    <button type="button" className="text-btn" onClick={a.accion.fn}>
                      {a.accion.t}
                    </button>
                    {a.cerrar && (
                      <button type="button" className="x-btn" onClick={a.cerrar} aria-label="Ocultar por ahora">
                        <Icon n="x" size={16} />
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="group">
        <div className="group-head">
          <h3>Cuota de la moto</h3>
          <span className="muted small">se paga el {fechaCorta(addDays(C.fin, 1))}</span>
        </div>
        <button className="panel" type="button" onClick={() => abrir({ tipo: 'bolsillo', key: 'cuota' })}>
          <div className="cuota-head">
            <div className="cuota-nums">
              <b className="money">{clp(Math.max(0, Math.min(C.pagado, cfg.cuota)))}</b>
              <span className="muted">de {clp(cfg.cuota)}</span>
            </div>
            <span className={'pill' + (lista ? ' ok' : '')}>{lista ? `Lista · ${cfg.fase2.cuota}% adelanto` : `${Math.round(ph.pct)}% a cuota`}</span>
          </div>
          <div className={'progress' + (lista ? ' ok' : '')}>
            <i style={{ width: pct * 100 + '%' }} />
            {cfg.cuota > 0 && !lista && <em style={{ left: Math.min(100, (cfg.diaObjetivo / (daysBetween(C.inicio, C.fin) + 1)) * 100) + '%' }} title={`Meta: ${fechaCorta(C.objetivo)}`} />}
          </div>
          <span className="caption">{estado}</span>
        </button>
      </section>

      <section className="group">
        <div className="group-head">
          <h3>Bolsillos</h3>
        </div>
        <ul className="list">
          {bolsillos.map((b) => (
            <li key={b.key}>
              <button className="li" type="button" onClick={() => abrir({ tipo: 'bolsillo', key: b.key })}>
                <span className="avatar dotted" style={{ ['--c' as string]: b.color }}>
                  <i />
                </span>
                <span className="li-main">
                  <b>{b.nombre}</b>
                  <small>{b.desc}</small>
                </span>
                <span className="chev">
                  <span className={'money' + (r.saldos[b.key] < 0 ? ' neg' : '')} style={r.saldos[b.key] < 0 ? undefined : { color: 'var(--ink)' }}>
                    {clp(r.saldos[b.key])}
                  </span>
                  <Icon n="right" size={16} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="group">
        <div className="group-head">
          <h3>Esta semana</h3>
          <span className="muted small">
            {diasSemana} {diasSemana === 1 ? 'día' : 'días'} · {semana.length} {semana.length === 1 ? 'pedido' : 'pedidos'}
          </span>
        </div>
        <div className="panel">
          <div className="cuota-nums">
            <b className="money">{clp(ingSemana)}</b>
            <span className="muted">te llegó</span>
          </div>
          {hayPartes ? (
            <>
              <div className="split-bar">
                {partesSemana
                  .filter((x) => x.v > 0.5)
                  .map((x) => (
                    <i key={x.n} style={{ flex: x.v, background: x.c }} title={`${x.n}: ${clp(x.v)}`} />
                  ))}
              </div>
              <ul className="split-leg">
                {partesSemana.map((x) => (
                  <li key={x.n}>
                    <i style={{ background: x.c }} />
                    <span>{x.n}</span>
                    <b>{clp(x.v)}</b>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <span className="caption">Cuando registres pedidos verás cuánto fue a la cuota, para ti, al ahorro, a inversión y a mantención.</span>
          )}
        </div>
      </section>

      <section className="group">
        <ul className="list">
          <li>
            <button className="li" type="button" onClick={() => abrir({ tipo: 'moto' })}>
              <span className="avatar soft">
                <Icon n="wrench" size={18} />
              </span>
              <span className="li-main">
                <b>Mi moto{m.actual !== null ? ` · ${num(m.actual)} km` : ''}</b>
                <small>
                  {m.actual === null
                    ? 'Anota el kilometraje y te aviso las mantenciones'
                    : masUrgente
                      ? `${masUrgente.nombre}: ${textoMantencion(masUrgente).toLowerCase()}`
                      : 'Marca tus últimas mantenciones para recibir avisos'}
                </small>
              </span>
              <span className="chev">
                {m.kmPorLitro ? <small className="muted">{num(m.kmPorLitro, 1)} km/L</small> : null}
                <Icon n="right" size={16} />
              </span>
            </button>
          </li>
        </ul>
      </section>

      <section className="group">
        <div className="group-head">
          <h3>Actividad reciente</h3>
          <a href="#pedidos">Ver todo</a>
        </div>
        {actividad.length ? (
          <ul className="list">
            {actividad.map((x) =>
              x.p ? <PedidoFila key={x.p.id} p={x.p} r={r} abrir={abrir} conFecha={x.fecha !== hoy} /> : <DescuentoFila key={x.d!.id} d={x.d!} abrir={abrir} conFecha={x.fecha !== hoy} />,
            )}
          </ul>
        ) : (
          <div className="panel empty-card">
            <b>Aún no hay pedidos</b>
            <p className="muted">Toca + para registrar tu primer pedido, o importa tus datos en Ajustes.</p>
            <a className="btn" href="#ajustes">
              Importar datos
            </a>
          </div>
        )}
      </section>
      <p className="foot">
        {fechaLarga(hoy)} · ciclo {fechaCorta(C.inicio)} – {fechaCorta(C.fin)}
      </p>
    </div>
  )
}
