import { useEffect, useState } from 'react'
import { BOLSILLOS, COLOR_BENCINA, addDays, cicloActual, cicloDe, cuotaPorPagar, daysBetween, fromISO, ingreso, ordenar, pctHoy, proyeccion, toISO, type Pedido } from '../lib/engine'
import { compartirRespaldo, nuevoId, setDatos } from '../lib/store'
import { clp, duracion, fechaCorta, fechaLarga, hoyISO, mesDe, num, saludo } from '../lib/format'
import { toast, type Ctx } from '../App'
import { Icon, ICONO_BOLSILLO } from '../components/Icon'
import { textoMantencion } from '../components/MotoSheet'

export function PedidoFila({ p, r, abrir, conFecha }: { p: Pedido; r: Ctx['r']; abrir: Ctx['abrir']; conFecha?: boolean }) {
  const a = r.asign[p.id]
  return (
    <li>
      <button className="tx" type="button" onClick={() => abrir({ tipo: 'pedido', pedido: p })}>
        <span className={'tx-ico ' + p.app}>{p.app === 'uber' ? 'U' : 'PY'}</span>
        <span className="tx-main">
          <b>{p.app === 'uber' ? 'Uber Eats' : 'PedidosYa'}</b>
          <small>
            {conFecha ? fechaCorta(p.fecha) + ' · ' : ''}
            {p.hora} · {num(p.km, 1)} km{p.minutos ? ` · ${num(p.minutos)} min` : ''}
            {p.propina ? ` · propina ${clp(p.propina)}` : ''}
          </small>
        </span>
        <span className="tx-amt">
          +{clp(ingreso(p))}
          {a && <small>{a.fase === 1 ? `${Math.round(a.pctCuota)}% a cuota` : 'cuota lista'}</small>}
        </span>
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

type Aviso = { id: string; icono: string; color: string; titulo: string; texto?: string; acciones: { t: string; fn: () => void; pri?: boolean }[] }

export default function Inicio({ datos, r, m, abrir, instalar }: Ctx) {
  const cfg = datos.config
  const hoy = hoyISO()
  const C = cicloActual(cfg, r, hoy)
  const lista = C.pagado >= cfg.cuota - 0.5 && cfg.cuota > 0
  const pct = cfg.cuota ? Math.min(1, C.pagado / cfg.cuota) : 0
  const ph = pctHoy(cfg, r, hoy)
  const pr = proyeccion(cfg, r, datos.pedidos, hoy)
  const saldoTotal = Object.values(r.saldos).reduce((a, b) => a + b, 0)
  const activa = datos.jornadas.find((j) => !j.fin)
  const ahora = useAhora(!!activa)

  // semana actual (lunes a domingo)
  const lunes = addDays(hoy, -((fromISO(hoy).getDay() + 6) % 7))
  const semana = datos.pedidos.filter((p) => p.fecha >= lunes && p.fecha <= hoy)
  const ingSemana = semana.reduce((a, p) => a + ingreso(p), 0)
  const diasSemana = new Set(semana.map((p) => p.fecha)).size
  const hoyPedidos = semana.filter((p) => p.fecha === hoy)
  const ingHoy = hoyPedidos.reduce((a, p) => a + ingreso(p), 0)
  const ultimos = ordenar(datos.pedidos).reverse().slice(0, 5)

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
      toast('Jornada iniciada. Registra tus pedidos y al final la terminas')
    }
  }

  const ocultar = (id: string, dias: number) => setDatos((d) => ({ ...d, avisos: { ...d.avisos, [id]: addDays(hoy, dias) } }))
  const visible = (id: string) => !datos.avisos[id] || datos.avisos[id] <= hoy

  /* ---------- pendientes ---------- */
  const avisos: Aviso[] = []
  if (cfg.impuestoModo === 'pendiente' && visible('impuesto'))
    avisos.push({
      id: 'impuesto',
      icono: 'bulb',
      color: '#1F4FFF',
      titulo: '¿El monto que anotas es antes o después del impuesto?',
      texto: `Si es antes, resto solo el ${num(cfg.impuestoPct, 2)}% de retención en cada pedido y ya no tienes que anotarlo.`,
      acciones: [
        { t: 'Antes: réstalo tú', pri: true, fn: () => { setDatos((d) => ({ ...d, config: { ...d.config, impuestoModo: 'auto' } })); toast('Listo: el impuesto se resta solo') } },
        { t: 'Después', fn: () => { setDatos((d) => ({ ...d, config: { ...d.config, impuestoModo: 'manual' } })); toast('Listo: anotas el monto que te llega') } },
      ],
    })
  const cp = cuotaPorPagar(cfg, r, datos.pedidos, datos.movimientos, hoy)
  if (cp && visible('cuota-' + cp.ciclo))
    avisos.push({
      id: 'cuota',
      icono: 'bike',
      color: '#1F4FFF',
      titulo: `Toca pagar la cuota del ${fechaCorta(cp.ciclo)}`,
      texto: `Juntaste ${clp(cp.juntado)} en ${mesDe(cicloDe(addDays(cp.ciclo, -1), cfg.diaCorte).inicio)} y tienes ${clp(Math.max(0, cp.saldo))} en el bolsillo Cuota.`,
      acciones: [
        { t: 'Ya la pagué', pri: true, fn: () => abrir({ tipo: 'mov', mov: 'cuota', monto: Math.min(cfg.cuota, Math.max(0, cp.saldo)) || cfg.cuota }) },
        { t: 'Ahora no', fn: () => ocultar('cuota-' + cp.ciclo, 1) },
      ],
    })
  const urgente = m.estados.filter((e) => e.nivel === 'vencida' || e.nivel === 'pronto').sort((a, b) => (a.falta ?? 0) - (b.falta ?? 0))[0]
  if (urgente && visible('mant-' + urgente.id))
    avisos.push({
      id: 'mant',
      icono: 'wrench',
      color: urgente.nivel === 'vencida' ? '#E03A3A' : '#F28C28',
      titulo: `${urgente.nombre}: ${textoMantencion(urgente).toLowerCase()}`,
      acciones: [
        { t: 'Ver mi moto', pri: true, fn: () => abrir({ tipo: 'moto' }) },
        { t: 'Ahora no', fn: () => ocultar('mant-' + urgente.id, 2) },
      ],
    })
  const diasSinRespaldo = datos.ultimoRespaldo ? Math.floor((Date.now() - datos.ultimoRespaldo) / 864e5) : null
  if (datos.pedidos.length >= 5 && (diasSinRespaldo === null || diasSinRespaldo >= 7) && visible('respaldo'))
    avisos.push({
      id: 'respaldo',
      icono: 'up',
      color: '#00A88F',
      titulo: diasSinRespaldo === null ? 'Respalda tus datos' : `Llevas ${diasSinRespaldo} días sin respaldo`,
      texto: `Tus ${datos.pedidos.length} pedidos viven solo en este celular. Mándate el respaldo por WhatsApp o guárdalo en Drive.`,
      acciones: [
        { t: 'Respaldar', pri: true, fn: async () => { if (await compartirRespaldo(datos, hoy)) { setDatos((d) => ({ ...d, ultimoRespaldo: Date.now() })); toast('Respaldo listo') } } },
        { t: 'Ahora no', fn: () => ocultar('respaldo', 3) },
      ],
    })
  if (instalar && visible('instalar'))
    avisos.push({
      id: 'instalar',
      icono: 'down',
      color: '#1F4FFF',
      titulo: 'Instala Mi Ruta en tu pantalla de inicio',
      texto: 'Se abre como una app y funciona sin internet.',
      acciones: [
        { t: 'Instalar', pri: true, fn: () => void instalar() },
        { t: 'Ahora no', fn: () => ocultar('instalar', 7) },
      ],
    })

  let estado: string
  if (lista) estado = C.listaEl && C.listaEl !== C.inicio ? `Lista el ${fechaCorta(C.listaEl)} · ya llevas ${clp(C.adelanto)} para la próxima` : 'Cubierta con el adelanto del mes anterior'
  else if (pr.cuotaLista && pr.alcanza) estado = `Faltan ${clp(cfg.cuota - C.pagado)} · a tu ritmo, lista aprox. el ${fechaCorta(pr.cuotaLista)}`
  else estado = `Faltan ${clp(cfg.cuota - C.pagado)} · a este ritmo no alcanza antes del ${fechaCorta(C.fin)}`
  const diasObjetivo = daysBetween(hoy, C.objetivo)

  const masUrgente = m.estados.filter((e) => e.nivel !== 'sin').sort((a, b) => (a.falta ?? 0) - (b.falta ?? 0))[0]

  return (
    <div className="screen">
      <header className="top">
        <div>
          <span className="muted">{saludo()}</span>
          <h1>Mi Ruta</h1>
        </div>
        <button className={'chip' + (activa ? ' on' : '')} type="button" onClick={jornada}>
          <Icon n={activa ? 'stop' : 'play'} size={14} />
          {activa ? 'Terminar jornada' : 'Iniciar jornada'}
        </button>
      </header>

      <section className="hero">
        <span>Saldo total en tus bolsillos</span>
        <b className="money hero-num">{clp(saldoTotal)}</b>
        <span className="hero-free">
          Libre para gastar <b>{clp(r.saldos.personal)}</b>
        </span>
        <div className="hero-row">
          <span>
            Hoy <b>{clp(ingHoy)}</b> · {hoyPedidos.length} {hoyPedidos.length === 1 ? 'pedido' : 'pedidos'}
          </span>
          <span>
            Este mes <b>{clp(C.ingreso)}</b>
          </span>
        </div>
      </section>

      <div className="quick">
        <button type="button" onClick={() => abrir({ tipo: 'pedido' })}>
          <span>
            <Icon n="plus" />
          </span>
          Pedido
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
          Pagar cuota
        </button>
      </div>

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
        <section className="avisos" aria-label="Pendientes">
          {avisos.map((a) => (
            <div key={a.id} className="aviso" style={{ ['--c' as string]: a.color }}>
              <span className="bol-ico">
                <Icon n={a.icono} size={20} />
              </span>
              <div className="grow">
                <b>{a.titulo}</b>
                {a.texto && <p>{a.texto}</p>}
                <div className="aviso-acc">
                  {a.acciones.map((x) => (
                    <button key={x.t} type="button" className={'btn sm' + (x.pri ? ' primary' : '')} onClick={x.fn}>
                      {x.t}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </section>
      )}

      <button className="card cuota-card" type="button" onClick={() => abrir({ tipo: 'bolsillo', key: 'cuota' })}>
        <div className="row">
          <span className="bol-ico" style={{ ['--c' as string]: BOLSILLOS[0].color }}>
            <Icon n="bike" />
          </span>
          <span className="grow">
            <b>Cuota de la moto</b>
            <small className="muted">
              {lista ? 'Lista: ahora gana más tu bolsillo' : diasObjetivo >= 0 ? `Meta: ${fechaCorta(C.objetivo)}` : 'Se pasó la fecha meta'} · se paga el {fechaCorta(addDays(C.fin, 1))}
            </small>
          </span>
          <span className={'pill' + (lista ? ' ok' : '')}>{lista ? `${ph.pct}% adelanto` : `${Math.round(ph.pct)}% a cuota`}</span>
        </div>
        <div className="cuota-nums">
          <b className="money">{clp(Math.min(C.pagado, cfg.cuota))}</b>
          <span className="muted">de {clp(cfg.cuota)}</span>
        </div>
        <div className="progress">
          <i style={{ width: pct * 100 + '%' }} />
          {cfg.cuota > 0 && <em style={{ left: Math.min(100, (cfg.diaObjetivo / (daysBetween(C.inicio, C.fin) + 1)) * 100) + '%' }} title="Fecha meta" />}
        </div>
        <small className="muted">{estado}</small>
      </button>

      <div className="bolsillos">
        {[...BOLSILLOS.slice(1), { key: 'bencina' as const, nombre: 'Bencina', color: COLOR_BENCINA, desc: '' }].map((b) => (
          <button key={b.key} className={'card bol' + (b.key === 'personal' ? ' wide' : '')} type="button" onClick={() => abrir({ tipo: 'bolsillo', key: b.key })} style={{ ['--c' as string]: b.color }}>
            <span className="bol-ico">
              <Icon n={ICONO_BOLSILLO[b.key]} size={20} />
            </span>
            <span className="bol-name">{b.nombre}</span>
            <b className={'money' + (r.saldos[b.key] < 0 ? ' neg' : '')}>{clp(r.saldos[b.key])}</b>
          </button>
        ))}
      </div>

      <button className="card moto-card" type="button" onClick={() => abrir({ tipo: 'moto' })}>
        <span className="bol-ico" style={{ ['--c' as string]: '#F28C28' }}>
          <Icon n="wrench" />
        </span>
        <span className="grow">
          <b>Mi moto{m.actual !== null ? ` · ${num(m.actual)} km` : ''}</b>
          <small className="muted">
            {m.actual === null
              ? 'Anota el kilometraje y te aviso cuándo toca el aceite'
              : masUrgente
                ? `${masUrgente.nombre}: ${textoMantencion(masUrgente).toLowerCase()}`
                : 'Marca tus últimas mantenciones para recibir avisos'}
            {m.kmPorLitro ? ` · ${num(m.kmPorLitro, 1)} km/L` : ''}
          </small>
        </span>
        <Icon n="right" size={18} />
      </button>

      <section className="card">
        <div className="row">
          <b className="grow">Esta semana</b>
          <span className="muted">
            {diasSemana} {diasSemana === 1 ? 'día' : 'días'} · {semana.length} pedidos
          </span>
        </div>
        <div className="cuota-nums">
          <b className="money">{clp(ingSemana)}</b>
          <span className="muted">de {clp(cfg.metaSemanal)}</span>
        </div>
        <div className="progress green">
          <i style={{ width: Math.min(100, cfg.metaSemanal ? (ingSemana / cfg.metaSemanal) * 100 : 0) + '%' }} />
        </div>
        <small className="muted">
          {pr.estimado ? 'Con tu estimación semanal' : 'A tu ritmo'}, cierras {mesDe(C.inicio)} con unos <b>{clp(Math.round(pr.ingresoFinal / 1000) * 1000)}</b> de ingreso.
        </small>
      </section>

      <div className="row section-head">
        <h3>Últimos pedidos</h3>
        <a href="#pedidos">Ver todos</a>
      </div>
      {ultimos.length ? (
        <ul className="tx-list card">
          {ultimos.map((p) => (
            <PedidoFila key={p.id} p={p} r={r} abrir={abrir} conFecha={p.fecha !== hoy} />
          ))}
        </ul>
      ) : (
        <div className="card empty-card">
          <b>Aún no hay pedidos</b>
          <p className="muted">Toca el botón + para registrar tu primer pedido, o importa los datos de tu app anterior en Ajustes.</p>
          <a className="btn" href="#ajustes">
            Importar datos
          </a>
        </div>
      )}
      <p className="foot muted">
        {fechaLarga(hoy)} · ciclo {fechaCorta(C.inicio)} – {fechaCorta(C.fin)}
      </p>
    </div>
  )
}
