import { useEffect, useRef, useState } from 'react'
import { BOLSILLOS, DEFAULT_CONFIG, costoKm, ingreso, ordenar, type BolsilloKey, type Config, type Mantencion } from '../lib/engine'
import { compartirRespaldo, descargar, nuevoId, parsearImport, setDatos, sumaPcts, type Importado } from '../lib/store'
import { clp, fechaCorta, hoyISO, num } from '../lib/format'
import { toast, type Ctx } from '../App'
import { Confirmar, Sheet } from '../components/Sheet'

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
  // si los ajustes cambian desde otra pantalla (avisos, mantenciones, importación) y aquí no hay cambios sin guardar, se actualizan
  const base = useRef(datos.config)
  useEffect(() => {
    if (base.current !== datos.config) {
      setC((actual) => (JSON.stringify(actual) === JSON.stringify(base.current) ? structuredClone(datos.config) : actual))
      base.current = datos.config
    }
  }, [datos.config])
  const setMant = (i: number, p: Partial<Mantencion>) => setC({ ...c, mantenciones: c.mantenciones.map((x, j) => (j === i ? { ...x, ...p } : x)) })
  const diasRespaldo = datos.ultimoRespaldo ? Math.floor((Date.now() - datos.ultimoRespaldo) / 864e5) : null
  const set = (p: Partial<Config>) => setC({ ...c, ...p })
  const setPct = (fase: 'fase1' | 'fase2', k: BolsilloKey, v: number) => setC({ ...c, [fase]: { ...c[fase], [k]: v || 0 } })
  const s1 = sumaPcts(c.fase1)
  const s2 = sumaPcts(c.fase2)
  const ck = costoKm(datos.config, datos.pedidos, datos.movimientos)
  const cambiado = JSON.stringify(c) !== JSON.stringify(datos.config)

  const guardar = () => {
    if (s1 !== 100 || s2 !== 100) return toast('Cada fase debe sumar 100%')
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
      if (!res.pedidos.length) return toast('No encontré pedidos con fecha')
      setPrev(res)
    } catch {
      toast('No pude leer el archivo. Debe ser JSON o CSV.')
    }
  }

  return (
    <div className="screen">
      <header className="top">
        <h1>Ajustes</h1>
      </header>

      <section className="card">
        <b>Cuota de la moto</b>
        <div className="grid2">
          <Num id="c-cuota" label="Cuota mensual" value={c.cuota} onChange={(n) => set({ cuota: n })} suf="CLP" />
          <Num id="c-corte" label="Día de pago (inicio del ciclo)" value={c.diaCorte} onChange={(n) => set({ diaCorte: n })} />
        </div>
        <label className="field">
          <span>Cuánto va a la cuota mientras falta</span>
          <select id="c-modo" value={c.modoCuota} onChange={(e) => set({ modoCuota: e.target.value as Config['modoCuota'] })}>
            <option value="auto">Automático (meta por fecha)</option>
            <option value="fijo">Fijo (siempre el % de fase 1)</option>
          </select>
        </label>
        {c.modoCuota === 'auto' && (
          <>
            <div className="grid2">
              <Num id="c-obj" label="Tener la cuota lista el día" value={c.diaObjetivo} onChange={(n) => set({ diaObjetivo: n })} suf="del ciclo" />
              <Num id="c-sem" label="Lo que haces por semana (aprox.)" value={c.semanaEstimada} onChange={(n) => set({ semanaEstimada: n })} suf="CLP" />
              <Num id="c-min" label="Mínimo a la cuota" value={c.pctMin} onChange={(n) => set({ pctMin: n })} suf="%" />
              <Num id="c-max" label="Máximo a la cuota" value={c.pctMax} onChange={(n) => set({ pctMax: n })} suf="%" />
            </div>
            <p className="note">
              Cada pedido calcula cuánto falta y cuántos días quedan hasta el día {c.diaObjetivo}, y ajusta el % entre {c.pctMin}% y {c.pctMax}%. Si vas adelantado baja; si vas atrasado sube. Con 2 semanas de pedidos usa tu promedio real en vez de la estimación.
            </p>
          </>
        )}
      </section>

      <section className="card">
        <b>Reparto · fase 1 (juntando cuota)</b>
        <p className="muted small">{c.modoCuota === 'auto' ? 'En automático el % de cuota cambia solo; lo demás se reparte en esta proporción.' : 'Se usa tal cual mientras falta la cuota.'}</p>
        <div className="pcts">
          {BOLSILLOS.map((b) => (
            <Num key={b.key} id={`f1-${b.key}`} label={b.nombre} value={c.fase1[b.key]} onChange={(n) => setPct('fase1', b.key, n)} suf="%" />
          ))}
        </div>
        <p className={'sum' + (s1 !== 100 ? ' bad' : '')}>Suma {s1}%</p>
        <b>Reparto · fase 2 (cuota lista)</b>
        <p className="muted small">"Cuota moto" aquí es adelanto: se guarda y el próximo mes empieza con eso abonado.</p>
        <div className="pcts">
          {BOLSILLOS.map((b) => (
            <Num key={b.key} id={`f2-${b.key}`} label={b.key === 'cuota' ? 'Adelanto' : b.nombre} value={c.fase2[b.key]} onChange={(n) => setPct('fase2', b.key, n)} suf="%" />
          ))}
        </div>
        <p className={'sum' + (s2 !== 100 ? ' bad' : '')}>Suma {s2}%</p>
        <button className="link" type="button" onClick={() => setC({ ...c, fase1: { ...DEFAULT_CONFIG.fase1 }, fase2: { ...DEFAULT_CONFIG.fase2 }, pctMin: DEFAULT_CONFIG.pctMin, pctMax: DEFAULT_CONFIG.pctMax, diaObjetivo: DEFAULT_CONFIG.diaObjetivo })}>
          Volver a los valores sugeridos
        </button>
      </section>

      <section className="card">
        <b>Impuestos</b>
        <label className="field">
          <span>El monto que anoto en cada pedido es…</span>
          <select id="c-imp" value={c.impuestoModo} onChange={(e) => set({ impuestoModo: e.target.value as Config['impuestoModo'] })}>
            {c.impuestoModo === 'pendiente' && <option value="pendiente">Aún no elijo</option>}
            <option value="auto">Antes del impuesto: la app lo resta</option>
            <option value="manual">Lo que me llega: no restar nada</option>
          </select>
        </label>
        {c.impuestoModo === 'auto' && (
          <>
            <div className="grid2">
              <Num id="c-imp-pct" label="Retención" value={c.impuestoPct} onChange={(n) => set({ impuestoPct: n })} step="0.01" suf="%" />
            </div>
            <label className="check">
              <input id="c-imp-prop" type="checkbox" checked={c.impuestoEnPropina} onChange={(e) => set({ impuestoEnPropina: e.target.checked })} />
              <span>Restarlo también a las propinas</span>
            </label>
          </>
        )}
        <p className="note">
          En 2026 la retención de las boletas de honorarios es 15,25% (sube a 16% en 2027). Esa plata paga tus cotizaciones y parte puede volverte en la Operación Renta de abril.
        </p>
      </section>

      <section className="card">
        <b>Bencina y metas</b>
        <label className="field">
          <span>Costo por km</span>
          <select id="c-ckm" value={c.costoKmModo} onChange={(e) => set({ costoKmModo: e.target.value as Config['costoKmModo'] })}>
            <option value="auto">Automático con mis cargas</option>
            <option value="fijo">Fijo</option>
          </select>
        </label>
        <div className="grid2">
          <Num id="c-ck" label="Valor fijo por km" value={c.costoKm} onChange={(n) => set({ costoKm: n })} step="0.01" suf="CLP" />
          <Num id="c-meta" label="Meta semanal" value={c.metaSemanal} onChange={(n) => set({ metaSemanal: n })} suf="CLP" />
        </div>
        <p className="note">{ck.real ? `Según tus cargas, hoy te cuesta ${clp(ck.real)} por km.` : 'Con 2 cargas de bencina o más se calcula tu costo real.'}</p>
      </section>

      <section className="card">
        <b>Mantenciones de la moto</b>
        <p className="muted small">La app te avisa cuando se acerca cada una, según el kilometraje que anotas al cargar bencina.</p>
        {c.mantenciones.map((x, i) => (
          <div key={x.id} className="mant-edit">
            <label className="field">
              <span>Mantención</span>
              <input id={`mt-n-${x.id}`} type="text" maxLength={40} value={x.nombre} onChange={(e) => setMant(i, { nombre: e.target.value })} />
            </label>
            <Num id={`mt-k-${x.id}`} label="Cada" value={x.cadaKm} onChange={(n) => setMant(i, { cadaKm: n || 0 })} suf="km" />
            <button className="icon-btn sm" type="button" aria-label={`Quitar ${x.nombre}`} onClick={() => setC({ ...c, mantenciones: c.mantenciones.filter((_, j) => j !== i) })}>
              ✕
            </button>
          </div>
        ))}
        <button className="link" type="button" onClick={() => setC({ ...c, mantenciones: [...c.mantenciones, { id: nuevoId(), nombre: '', cadaKm: 1000, ultimoKm: null }] })}>
          + Agregar mantención
        </button>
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

      <section className="card">
        <b>Respaldo</b>
        <p className="muted small">
          Tus datos viven solo en este celular. {diasRespaldo === null ? 'Aún no haces ningún respaldo.' : diasRespaldo === 0 ? 'Último respaldo: hoy.' : `Último respaldo: hace ${diasRespaldo} ${diasRespaldo === 1 ? 'día' : 'días'}.`}
        </p>
        <button
          className="btn primary full"
          type="button"
          onClick={async () => {
            if (await compartirRespaldo(datos, hoyISO())) {
              setDatos((d) => ({ ...d, ultimoRespaldo: Date.now() }))
              toast('Respaldo listo')
            }
          }}
        >
          Enviar respaldo (WhatsApp, Drive…)
        </button>
        <div className="acciones start">
          <button
            className="btn"
            type="button"
            onClick={() => {
              descargar(`mi-ruta-respaldo-${hoyISO()}.json`, JSON.stringify(datos, null, 1), 'application/json')
              setDatos((d) => ({ ...d, ultimoRespaldo: Date.now() }))
            }}
          >
            Descargar respaldo
          </button>
          <button
            className="btn"
            type="button"
            onClick={() =>
              descargar(
                `mi-ruta-pedidos-${hoyISO()}.csv`,
                ['fecha,hora,plataforma,monto,propina,bono,descuento,km,minutos,ingreso,bencina,neto', ...ordenar(datos.pedidos).map((p) => { const a = r.asign[p.id]; return [p.fecha, p.hora, p.app === 'uber' ? 'Uber Eats' : 'PedidosYa', p.monto, p.propina, p.bono, p.descuento, p.km, p.minutos, ingreso(p), Math.round(a?.bencina || 0), Math.round(a?.neto || 0)].join(',') })].join('\n'),
                'text/csv',
              )
            }
          >
            Pedidos (CSV)
          </button>
        </div>
        <b style={{ marginTop: 18 }}>Importar</b>
        <p className="muted small">Para pasar tus datos a otro celular, abre aquí el archivo de respaldo. También acepta un CSV con columnas como fecha, hora, monto, km, tiempo, propina y plataforma.</p>
        <label className="field">
          <span>Archivo</span>
          <input id="imp-file" type="file" accept=".json,.csv,.txt" onChange={async (e) => { const f = e.target.files?.[0]; if (f) revisar(await f.text()) }} />
        </label>
        <label className="field">
          <span>…o pega el contenido</span>
          <textarea id="imp-text" rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} />
        </label>
        <button className="btn" type="button" disabled={!texto.trim()} onClick={() => revisar(texto)}>
          Revisar
        </button>
      </section>

      <section className="card">
        <b>Instalar la app</b>
        {instalar ? (
          <>
            <p className="muted small">Agrega Mi Ruta a tu pantalla de inicio: se abre como una app y funciona sin internet.</p>
            <button className="btn primary full" type="button" onClick={() => void instalar()}>
              Instalar Mi Ruta
            </button>
          </>
        ) : (
          <p className="muted small">
            Si aún no la tienes instalada: en Chrome toca el menú ⋮ → <b>Instalar app</b>. En iPhone, en Safari toca Compartir → <b>Agregar a inicio</b>.
          </p>
        )}
      </section>

      <section className="card">
        <b>Borrar todo</b>
        <p className="muted small">Elimina pedidos, movimientos, jornadas y kilometrajes de este celular. Los ajustes se mantienen.</p>
        <button className="btn danger" type="button" onClick={() => setBorrar(true)}>
          Borrar mis datos
        </button>
      </section>
      <p className="foot muted">Mi Ruta · versión 2.0</p>

      {prev && (
        <Sheet titulo="Importar pedidos" cerrar={() => setPrev(null)}>
          {(() => {
            const fs = prev.pedidos.map((p) => p.fecha).sort()
            const tot = prev.pedidos.reduce((a, p) => a + ingreso(p), 0)
            return (
              <p>
                Encontré <b>{prev.pedidos.length} pedidos</b> del {fechaCorta(fs[0])} al {fechaCorta(fs[fs.length - 1])} por <b>{clp(tot)}</b>
                {prev.movimientos?.length ? `, ${prev.movimientos.length} movimientos` : ''}
                {prev.lecturas?.length ? ` y ${prev.lecturas.length} lecturas de kilometraje` : ''}. Se suman a los que ya tienes; si alguno ya existe, se reemplaza.
              </p>
            )
          })()}
          {prev.config && (
            <label className="check">
              <input id="imp-cfg" type="checkbox" checked={usarAjustes} onChange={(e) => setUsarAjustes(e.target.checked)} />
              <span>Usar también los ajustes del respaldo (cuota, %, mantenciones)</span>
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
                const mids = new Set((prev.movimientos || []).map((m) => m.id))
                const lids = new Set((prev.lecturas || []).map((l) => l.id))
                const jids = new Set((prev.jornadas || []).map((j) => j.id))
                setDatos((d) => ({
                  ...d,
                  pedidos: [...d.pedidos.filter((p) => !ids.has(p.id)), ...prev.pedidos],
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
          texto="Se borrarán todos tus pedidos, movimientos, jornadas y kilometrajes. No se puede deshacer: haz un respaldo antes."
          accion="Borrar todo"
          cerrar={() => setBorrar(false)}
          si={() => {
            setDatos((d) => ({ ...d, pedidos: [], movimientos: [], jornadas: [], lecturas: [], ultimoRespaldo: null }))
            toast('Datos borrados')
          }}
        />
      )}
    </div>
  )
}
