import { useEffect, useRef, useState } from 'react'
import { BOLSILLOS, DEFAULT_CONFIG, costoKm, ingreso, ordenar, type BolsilloKey, type Config, type Mantencion } from '../lib/engine'
import { compartirRespaldo, descargar, nuevoId, parsearImport, setDatos, sumaPcts, type Importado } from '../lib/store'
import { clp, fechaCorta, hoyISO } from '../lib/format'
import { toast, type Ctx } from '../App'
import { Confirmar, Sheet } from '../components/Sheet'
import { Icon } from '../components/Icon'

function Num({ id, label, value, onChange, step, suf }: { id: string; label: string; value: number; onChange: (n: number) => void; step?: string; suf?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      <div className="with-suf">
        <input id={id} type="number" inputMode={step ? 'decimal' : 'numeric'} step={step || '1'} min="0" value={Number.isFinite(value) ? value : ''} onChange={(e) => onChange(parseFloat(e.target.value))} />
        {suf && <em>{suf}</em>}
      </div>
    </label>
  )
}

export default function Ajustes({ datos, r, instalar }: Ctx) {
  const [c, setC] = useState<Config>(() => structuredClone(datos.config))
  const [texto, setTexto] = useState('')
  const [prev, setPrev] = useState<Importado | null>(null)
  const [usarAjustes, setUsarAjustes] = useState(true)
  const [borrar, setBorrar] = useState(false)
  // si los ajustes cambian desde otra pantalla (mantenciones, importación) y aquí no hay cambios sin guardar, se actualizan
  const base = useRef(datos.config)
  useEffect(() => {
    if (base.current !== datos.config) {
      setC((actual) => (JSON.stringify(actual) === JSON.stringify(base.current) ? structuredClone(datos.config) : actual))
      base.current = datos.config
    }
  }, [datos.config])
  const set = (p: Partial<Config>) => setC({ ...c, ...p })
  const setPct = (fase: 'fase1' | 'fase2', k: BolsilloKey, v: number) => setC({ ...c, [fase]: { ...c[fase], [k]: v || 0 } })
  const setMant = (i: number, p: Partial<Mantencion>) => setC({ ...c, mantenciones: c.mantenciones.map((x, j) => (j === i ? { ...x, ...p } : x)) })
  const s1 = sumaPcts(c.fase1)
  const s2 = sumaPcts(c.fase2)
  const ck = costoKm(datos.config, datos.pedidos, datos.movimientos)
  const cambiado = JSON.stringify(c) !== JSON.stringify(datos.config)
  const diasRespaldo = datos.ultimoRespaldo ? Math.floor((Date.now() - datos.ultimoRespaldo) / 864e5) : null

  const guardar = () => {
    if (s1 !== 100 || s2 !== 100) return toast('Cada parte del reparto debe sumar 100%')
    if (BOLSILLOS.some((b) => b.key !== 'cuota' && c.fase1[b.key] <= 0)) return toast('Mientras juntas la cuota, todos los bolsillos deben recibir algo')
    const cfg = {
      ...c,
      diaCorte: Math.min(28, Math.max(1, Math.round(c.diaCorte || 1))),
      pctMin: Math.min(c.pctMin, c.pctMax),
      mantenciones: c.mantenciones.filter((x) => x.nombre.trim() && x.cadaKm > 0).map((x) => ({ ...x, nombre: x.nombre.trim() })),
    }
    setDatos((d) => ({ ...d, config: cfg }))
    setC(cfg)
    toast('Ajustes guardados')
  }

  const revisar = (t: string) => {
    try {
      const res = parsearImport(t)
      if (!res.pedidos.length && !res.descuentos?.length) return toast('No encontré pedidos con fecha')
      setPrev(res)
    } catch {
      toast('No pude leer el archivo. Debe ser JSON o CSV.')
    }
  }

  const respaldar = async () => {
    if (await compartirRespaldo(datos, hoyISO())) {
      setDatos((d) => ({ ...d, ultimoRespaldo: Date.now() }))
      toast('Respaldo listo')
    }
  }

  return (
    <div className="screen">
      <header className="top">
        <h1>Ajustes</h1>
      </header>

      <section className="group" style={{ marginTop: 4 }}>
        <div className="group-head">
          <h3>Cuota de la moto</h3>
        </div>
        <div className="panel">
          <div className="grid2" style={{ marginTop: -12 }}>
            <Num id="c-cuota" label="Cuota mensual" value={c.cuota} onChange={(n) => set({ cuota: n })} suf="CLP" />
            <Num id="c-corte" label="Día de pago" value={c.diaCorte} onChange={(n) => set({ diaCorte: n })} />
          </div>
          <label className="field">
            <span>Cuánto va a la cuota mientras falta</span>
            <select id="c-modo" value={c.modoCuota} onChange={(e) => set({ modoCuota: e.target.value as Config['modoCuota'] })}>
              <option value="fijo">Fijo: el % que elijas abajo</option>
              <option value="auto">Automático: según una fecha meta</option>
            </select>
          </label>
          {c.modoCuota === 'auto' && (
            <>
              <div className="grid2">
                <Num id="c-obj" label="Lista el día" value={c.diaObjetivo} onChange={(n) => set({ diaObjetivo: n })} suf="del mes" />
                <Num id="c-sem" label="Haces por semana" value={c.semanaEstimada} onChange={(n) => set({ semanaEstimada: n })} suf="aprox." />
                <Num id="c-min" label="Mínimo a la cuota" value={c.pctMin} onChange={(n) => set({ pctMin: n })} suf="%" />
                <Num id="c-max" label="Máximo a la cuota" value={c.pctMax} onChange={(n) => set({ pctMax: n })} suf="%" />
              </div>
              <p className="note">El % se ajusta solo entre el mínimo y el máximo para tener la cuota lista el día {c.diaObjetivo}.</p>
            </>
          )}
        </div>
      </section>

      <section className="group">
        <div className="group-head">
          <h3>Reparto de cada pedido</h3>
        </div>
        <div className="panel">
          <p className="sec-title">Mientras juntas la cuota</p>
          <p className="sec-sub">{c.modoCuota === 'auto' ? 'El % de cuota cambia solo; el resto se reparte en esta proporción.' : 'La cuota se lleva la mayor parte y todos los bolsillos reciben algo.'}</p>
          <div className="pcts">
            {BOLSILLOS.map((b) => (
              <Num key={b.key} id={`f1-${b.key}`} label={b.key === 'cuota' ? 'Cuota' : b.nombre} value={c.fase1[b.key]} onChange={(n) => setPct('fase1', b.key, n)} suf="%" />
            ))}
          </div>
          <p className={'sum' + (s1 !== 100 ? ' bad' : '')}>Suma {s1}%</p>
          <div className="divider" />
          <p className="sec-title">Con la cuota lista</p>
          <p className="sec-sub">Una parte pequeña adelanta la próxima cuota y el resto crece en tus bolsillos.</p>
          <div className="pcts">
            {BOLSILLOS.map((b) => (
              <Num key={b.key} id={`f2-${b.key}`} label={b.key === 'cuota' ? 'Adelanto' : b.nombre} value={c.fase2[b.key]} onChange={(n) => setPct('fase2', b.key, n)} suf="%" />
            ))}
          </div>
          <p className={'sum' + (s2 !== 100 ? ' bad' : '')}>Suma {s2}%</p>
          <button
            className="link"
            type="button"
            onClick={() => setC({ ...c, modoCuota: DEFAULT_CONFIG.modoCuota, fase1: { ...DEFAULT_CONFIG.fase1 }, fase2: { ...DEFAULT_CONFIG.fase2 }, pctMin: DEFAULT_CONFIG.pctMin, pctMax: DEFAULT_CONFIG.pctMax, diaObjetivo: DEFAULT_CONFIG.diaObjetivo })}
          >
            Volver a los valores sugeridos
          </button>
        </div>
      </section>

      <section className="group">
        <div className="group-head">
          <h3>Descuentos</h3>
        </div>
        <div className="panel">
          <p className="sec-sub" style={{ marginTop: 0 }}>
            Se anotan a mano, cuando de verdad te los descuentan. En PedidosYa, uno a la semana con el botón <b>Descuento</b> de Inicio. En Uber, el del día: en el mismo pedido o como descuento aparte.
          </p>
          <p className="note">Un descuento se resta de tus bolsillos con los mismos % del reparto, porque esa plata nunca te llega. En 2026 la retención de impuesto de las boletas de honorarios es 15,25%.</p>
        </div>
      </section>

      <section className="group">
        <div className="group-head">
          <h3>Bencina</h3>
        </div>
        <div className="panel">
          <label className="field" style={{ marginTop: 0 }}>
            <span>Costo por km</span>
            <select id="c-ckm" value={c.costoKmModo} onChange={(e) => set({ costoKmModo: e.target.value as Config['costoKmModo'] })}>
              <option value="auto">Automático con mis cargas</option>
              <option value="fijo">Fijo</option>
            </select>
          </label>
          {c.costoKmModo === 'fijo' && <Num id="c-ck" label="Valor por km" value={c.costoKm} onChange={(n) => set({ costoKm: n })} step="0.01" suf="CLP" />}
          <p className="note">{ck.real ? `Según tus cargas, hoy te cuesta ${clp(ck.real)} por km.` : `Mientras no haya 2 cargas registradas se usa ${clp(c.costoKm)} por km.`}</p>
        </div>
      </section>

      <section className="group">
        <div className="group-head">
          <h3>Mantenciones de la moto</h3>
        </div>
        <div className="panel">
          <p className="sec-sub" style={{ marginTop: 0 }}>Te aviso cuando se acerque cada una, según el kilometraje que anotas al cargar bencina.</p>
          {c.mantenciones.map((x, i) => (
            <div key={x.id} className="mant-edit">
              <label className="field">
                <span>Mantención</span>
                <input id={`mt-n-${x.id}`} type="text" maxLength={40} value={x.nombre} onChange={(e) => setMant(i, { nombre: e.target.value })} />
              </label>
              <Num id={`mt-k-${x.id}`} label="Cada" value={x.cadaKm} onChange={(n) => setMant(i, { cadaKm: n || 0 })} suf="km" />
              <button className="icon-btn sm" type="button" aria-label={`Quitar ${x.nombre}`} onClick={() => setC({ ...c, mantenciones: c.mantenciones.filter((_, j) => j !== i) })}>
                <Icon n="x" size={15} />
              </button>
            </div>
          ))}
          <button className="link" type="button" onClick={() => setC({ ...c, mantenciones: [...c.mantenciones, { id: nuevoId(), nombre: '', cadaKm: 1000, ultimoKm: null }] })}>
            + Agregar mantención
          </button>
        </div>
      </section>

      {cambiado && (
        <div className="save-bar">
          <button className="btn" type="button" onClick={() => setC(structuredClone(datos.config))}>
            Descartar
          </button>
          <button className="btn primary grow" type="button" onClick={guardar}>
            Guardar ajustes
          </button>
        </div>
      )}

      <section className="group">
        <div className="group-head">
          <h3>Respaldo</h3>
          <span className="muted small">{diasRespaldo === null ? 'nunca' : diasRespaldo === 0 ? 'hoy' : `hace ${diasRespaldo} ${diasRespaldo === 1 ? 'día' : 'días'}`}</span>
        </div>
        <ul className="list">
          <li>
            <button className="li" type="button" onClick={respaldar}>
              <span className="avatar soft">
                <Icon n="up" size={17} />
              </span>
              <span className="li-main">
                <b>Enviar respaldo</b>
                <small>Por WhatsApp, Drive o correo</small>
              </span>
              <span className="chev">
                <Icon n="right" size={16} />
              </span>
            </button>
          </li>
          <li>
            <button
              className="li"
              type="button"
              onClick={() => {
                descargar(`mi-ruta-respaldo-${hoyISO()}.json`, JSON.stringify(datos, null, 1), 'application/json')
                setDatos((d) => ({ ...d, ultimoRespaldo: Date.now() }))
              }}
            >
              <span className="avatar soft">
                <Icon n="down" size={17} />
              </span>
              <span className="li-main">
                <b>Descargar respaldo</b>
                <small>Archivo para guardar o pasar a otro celular</small>
              </span>
              <span className="chev">
                <Icon n="right" size={16} />
              </span>
            </button>
          </li>
          <li>
            <button
              className="li"
              type="button"
              onClick={() =>
                descargar(
                  `mi-ruta-pedidos-${hoyISO()}.csv`,
                  [
                    'fecha,hora,plataforma,monto,propina,bono,descuento,km,minutos,ingreso,bencina,neto',
                    ...ordenar(datos.pedidos).map((p) => {
                      const a = r.asign[p.id]
                      return [p.fecha, p.hora, p.app === 'uber' ? 'Uber Eats' : 'PedidosYa', p.monto, p.propina, p.bono, p.descuento, p.km, p.minutos, ingreso(p), Math.round(a?.bencina || 0), Math.round(a?.neto || 0)].join(',')
                    }),
                    ...datos.descuentos.map((d) => [d.fecha, d.hora, d.app === 'uber' ? 'Uber Eats' : 'PedidosYa', 0, 0, 0, d.monto, 0, 0, -d.monto, 0, -d.monto].join(',')),
                  ].join('\n'),
                  'text/csv',
                )
              }
            >
              <span className="avatar soft">
                <Icon n="list" size={17} />
              </span>
              <span className="li-main">
                <b>Exportar a planilla</b>
                <small>Pedidos y descuentos en CSV</small>
              </span>
              <span className="chev">
                <Icon n="right" size={16} />
              </span>
            </button>
          </li>
        </ul>
        <div className="panel" style={{ marginTop: 10 }}>
          <p className="sec-title">Importar</p>
          <p className="sec-sub">Abre aquí un respaldo para pasar tus datos a otro celular. También acepta un CSV con fecha, hora, monto, km, tiempo, propina y plataforma.</p>
          <label className="field">
            <span>Archivo</span>
            <input
              id="imp-file"
              type="file"
              accept=".json,.csv,.txt"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                if (f) revisar(await f.text())
              }}
            />
          </label>
          <label className="field">
            <span>…o pega el contenido</span>
            <textarea id="imp-text" rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} />
          </label>
          <button className="btn" type="button" disabled={!texto.trim()} onClick={() => revisar(texto)}>
            Revisar
          </button>
        </div>
      </section>

      <section className="group">
        <div className="group-head">
          <h3>App</h3>
        </div>
        <ul className="list">
          {instalar ? (
            <li>
              <button className="li" type="button" onClick={() => void instalar()}>
                <span className="avatar soft">
                  <Icon n="down" size={17} />
                </span>
                <span className="li-main">
                  <b>Instalar Mi Ruta</b>
                  <small>Se abre como app y funciona sin internet</small>
                </span>
                <span className="chev">
                  <Icon n="right" size={16} />
                </span>
              </button>
            </li>
          ) : (
            <li>
              <div className="li">
                <span className="avatar soft">
                  <Icon n="down" size={17} />
                </span>
                <span className="li-main">
                  <b>Instalar</b>
                  <small style={{ whiteSpace: 'normal' }}>Chrome: menú ⋮ → Instalar app. iPhone: Compartir → Agregar a inicio.</small>
                </span>
                <span />
              </div>
            </li>
          )}
          <li>
            <button className="li" type="button" onClick={() => setBorrar(true)}>
              <span className="avatar desc">
                <Icon n="trash" size={16} />
              </span>
              <span className="li-main">
                <b style={{ color: 'var(--bad)' }}>Borrar mis datos</b>
                <small>Pedidos, descuentos, movimientos y kilometrajes</small>
              </span>
              <span />
            </button>
          </li>
        </ul>
      </section>
      <p className="foot">Mi Ruta · versión 2.1 · se actualiza sola</p>

      {prev && (
        <Sheet titulo="Importar datos" cerrar={() => setPrev(null)}>
          {(() => {
            const fs = prev.pedidos.map((p) => p.fecha).sort()
            const tot = prev.pedidos.reduce((a, p) => a + ingreso(p), 0)
            return (
              <p>
                {prev.pedidos.length ? (
                  <>
                    Encontré <b>{prev.pedidos.length} pedidos</b> del {fechaCorta(fs[0])} al {fechaCorta(fs[fs.length - 1])} por <b>{clp(tot)}</b>
                  </>
                ) : (
                  'Encontré datos'
                )}
                {prev.descuentos?.length ? `, ${prev.descuentos.length} descuentos` : ''}
                {prev.movimientos?.length ? `, ${prev.movimientos.length} movimientos` : ''}
                {prev.lecturas?.length ? ` y ${prev.lecturas.length} kilometrajes` : ''}. Se suman a los que ya tienes; si alguno ya existe, se reemplaza.
              </p>
            )
          })()}
          {prev.config && (
            <label className="check">
              <input id="imp-cfg" type="checkbox" checked={usarAjustes} onChange={(e) => setUsarAjustes(e.target.checked)} />
              <span>Usar también los ajustes del respaldo</span>
            </label>
          )}
          <div className="acciones">
            <button className="btn" type="button" onClick={() => setPrev(null)}>
              Cancelar
            </button>
            <button
              className="btn primary grow"
              type="button"
              onClick={() => {
                const ids = new Set(prev.pedidos.map((p) => p.id))
                const dids = new Set((prev.descuentos || []).map((d) => d.id))
                const mids = new Set((prev.movimientos || []).map((m) => m.id))
                const lids = new Set((prev.lecturas || []).map((l) => l.id))
                const jids = new Set((prev.jornadas || []).map((j) => j.id))
                setDatos((d) => ({
                  ...d,
                  pedidos: [...d.pedidos.filter((p) => !ids.has(p.id)), ...prev.pedidos],
                  descuentos: [...d.descuentos.filter((x) => !dids.has(x.id)), ...(prev.descuentos || [])],
                  movimientos: [...d.movimientos.filter((m) => !mids.has(m.id)), ...(prev.movimientos || [])],
                  lecturas: [...d.lecturas.filter((l) => !lids.has(l.id)), ...(prev.lecturas || [])],
                  jornadas: [...d.jornadas.filter((j) => !jids.has(j.id)), ...(prev.jornadas || [])],
                  config: prev.config && usarAjustes ? prev.config : d.config,
                }))
                setPrev(null)
                setTexto('')
                toast('Datos importados')
              }}
            >
              Importar
            </button>
          </div>
        </Sheet>
      )}
      {borrar && (
        <Confirmar
          texto="Se borrarán todos tus pedidos, descuentos, movimientos, jornadas y kilometrajes. No se puede deshacer: haz un respaldo antes."
          accion="Borrar todo"
          cerrar={() => setBorrar(false)}
          si={() => {
            setDatos((d) => ({ ...d, pedidos: [], descuentos: [], movimientos: [], jornadas: [], lecturas: [], ultimoRespaldo: null }))
            toast('Datos borrados')
          }}
        />
      )}
    </div>
  )
}
