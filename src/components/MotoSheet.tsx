import { useState } from 'react'
import { nuevoId, setDatos } from '../lib/store'
import { clp, fechaCorta, hoyISO, num } from '../lib/format'
import { toast, type Ctx } from '../App'
import type { EstadoMantencion } from '../lib/moto'
import { Icon } from './Icon'
import { Sheet } from './Sheet'

const n = (s: string) => parseFloat(s.replace(',', '.')) || 0

export function textoMantencion(e: EstadoMantencion) {
  if (e.nivel === 'sin') return 'Marca cuándo la hiciste'
  if (e.nivel === 'vencida') return `Toca ya · pasada por ${num(-(e.falta as number))} km`
  return `En ${num(e.falta as number)} km`
}

export default function MotoSheet({ m, cerrar }: Ctx & { cerrar: () => void }) {
  const [lectura, setLectura] = useState<string | null>(null)
  const [hecho, setHecho] = useState<string | null>(null)
  const [kmHecho, setKmHecho] = useState('')
  const [costo, setCosto] = useState('')

  const guardarLectura = () => {
    const km = Math.round(n(lectura || ''))
    if (km <= 0) return toast('Ingresa el kilometraje que marca la moto')
    setDatos((d) => ({ ...d, lecturas: [...d.lecturas, { id: nuevoId(), fecha: hoyISO(), km }] }))
    setLectura(null)
    toast(`Kilometraje anotado · ${num(km)} km`)
  }

  const marcarHecho = (e: EstadoMantencion) => {
    const km = Math.round(n(kmHecho))
    if (km <= 0) return toast('Ingresa con cuántos km la hiciste')
    const plata = Math.round(n(costo))
    setDatos((d) => ({
      ...d,
      config: { ...d.config, mantenciones: d.config.mantenciones.map((x) => (x.id === e.id ? { ...x, ultimoKm: km } : x)) },
      // si aún no hay kilometraje anotado, este sirve como primera lectura
      lecturas: m.actual === null ? [...d.lecturas, { id: nuevoId(), fecha: hoyISO(), km }] : d.lecturas,
      movimientos: plata > 0 ? [...d.movimientos, { id: nuevoId(), tipo: 'gasto', bolsillo: 'mant', monto: plata, fecha: hoyISO(), nota: e.nombre }] : d.movimientos,
    }))
    setHecho(null)
    setCosto('')
    toast(plata > 0 ? `${e.nombre} listo · ${clp(plata)} desde Mantención` : `${e.nombre} listo`)
  }

  return (
    <Sheet titulo="Mi moto" cerrar={cerrar}>
      <div className="bol-hero" style={{ ['--c' as string]: '#F28C28' }}>
        <span className="bol-ico">
          <Icon n="bike" />
        </span>
        <span className="muted">{m.actual === null ? 'Kilometraje' : 'Kilometraje aproximado'}</span>
        <b className="money big">{m.actual === null ? '—' : `${num(m.actual)} km`}</b>
        <span className="muted small">
          {m.ultima ? `Última lectura: ${num(m.ultima.km)} km el ${fechaCorta(m.ultima.fecha)}${m.actual !== m.ultima.km ? ' + tus pedidos desde entonces' : ''}` : 'Anota lo que marca el tablero de la moto'}
        </span>
      </div>

      {lectura === null ? (
        <button className="btn full" type="button" onClick={() => setLectura(m.actual ? String(m.actual) : '')}>
          Anotar kilometraje de hoy
        </button>
      ) : (
        <div className="inline-form">
          <label className="field">
            <span>¿Cuánto marca la moto?</span>
            <input id="moto-km" type="number" inputMode="numeric" min="0" value={lectura} onChange={(e) => setLectura(e.target.value)} autoFocus />
          </label>
          <div className="acciones">
            <button className="btn" type="button" onClick={() => setLectura(null)}>
              Cancelar
            </button>
            <button className="btn primary grow" type="button" onClick={guardarLectura}>
              Guardar
            </button>
          </div>
        </div>
      )}

      <div className="stat-grid three">
        <div className="stat-mini">
          <b>{m.kmPorLitro ? num(m.kmPorLitro, 1) : '—'}</b>
          <small>km por litro</small>
        </div>
        <div className="stat-mini">
          <b>{m.costoKmReal ? clp(m.costoKmReal) : '—'}</b>
          <small>bencina por km real</small>
        </div>
        <div className="stat-mini">
          <b>{m.lecturas >= 2 ? `${num((1 - 1 / m.ratio) * 100)}%` : '—'}</b>
          <small>km sin pedido</small>
        </div>
      </div>
      {m.lecturas < 2 && <p className="muted small">Con dos lecturas (por ejemplo, al cargar bencina) calculo tu rendimiento y cuántos km haces sin pedido.</p>}

      <h3 className="sub-title">Mantenciones</h3>
      <ul className="mant-list">
        {m.estados.map((e) => (
          <li key={e.id} className={'mant ' + e.nivel}>
            <div className="row">
              <span className="grow">
                <b>{e.nombre}</b>
                <small className="muted">
                  Cada {num(e.cadaKm)} km{e.ultimoKm != null ? ` · última a los ${num(e.ultimoKm)} km` : ''}
                </small>
              </span>
              <button
                className="btn sm"
                type="button"
                onClick={() => {
                  setHecho(hecho === e.id ? null : e.id)
                  setKmHecho(m.actual ? String(m.actual) : '')
                  setCosto('')
                }}
              >
                Hecho
              </button>
            </div>
            <span className="mant-estado">{textoMantencion(e)}</span>
            {hecho === e.id && (
              <div className="inline-form">
                <div className="grid2">
                  <label className="field">
                    <span>¿Con cuántos km?</span>
                    <input id={`mant-km-${e.id}`} type="number" inputMode="numeric" min="0" value={kmHecho} onChange={(ev) => setKmHecho(ev.target.value)} />
                  </label>
                  <label className="field">
                    <span>Costo (opcional)</span>
                    <input id={`mant-costo-${e.id}`} type="number" inputMode="numeric" min="0" value={costo} onChange={(ev) => setCosto(ev.target.value)} placeholder="0" />
                  </label>
                </div>
                <p className="muted small">El costo se descuenta del bolsillo Mantención.</p>
                <button className="btn primary full" type="button" onClick={() => marcarHecho(e)}>
                  Guardar
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="muted small center">
        Cambia los intervalos o agrega otras en <a href="#ajustes" onClick={cerrar}>Ajustes</a>.
      </p>
    </Sheet>
  )
}
