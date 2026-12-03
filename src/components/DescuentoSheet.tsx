import { useState } from 'react'
import { BOLSILLOS, pctHoy, type App, type BolsilloKey, type Descuento, type Resultado } from '../lib/engine'
import { nuevoId, setDatos, type Datos } from '../lib/store'
import { ahoraHM, clp, hoyISO } from '../lib/format'
import { toast } from '../App'
import { Confirmar, Sheet } from './Sheet'

const n = (s: string) => parseFloat(s.replace(',', '.')) || 0

/** Cómo se reparte un monto con los % de la fase en que va el ciclo (sirve para mostrar de dónde sale un descuento). */
export function repartoDe(datos: Datos, r: Resultado, monto: number) {
  const cfg = datos.config
  const ph = pctHoy(cfg, r, hoyISO())
  const out: { key: BolsilloKey; nombre: string; color: string; v: number }[] = []
  if (ph.fase === 1) {
    const resto = BOLSILLOS.filter((b) => b.key !== 'cuota').reduce((a, b) => a + cfg.fase1[b.key], 0)
    for (const b of BOLSILLOS) {
      const v = b.key === 'cuota' ? (monto * ph.pct) / 100 : resto > 0 ? (((monto * (100 - ph.pct)) / 100) * cfg.fase1[b.key]) / resto : 0
      out.push({ key: b.key, nombre: b.nombre, color: b.color, v })
    }
  } else {
    for (const b of BOLSILLOS) out.push({ key: b.key, nombre: b.key === 'cuota' ? 'Adelanto cuota' : b.nombre, color: b.color, v: (monto * cfg.fase2[b.key]) / 100 })
  }
  return { fase: ph.fase, partes: out }
}

export default function DescuentoSheet({ editar, datos, r, cerrar }: { editar?: Descuento; datos: Datos; r: Resultado; cerrar: () => void }) {
  const ultimo = [...datos.descuentos].sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora)).pop()
  const [app, setApp] = useState<App>(editar?.app || ultimo?.app || 'pya')
  const [monto, setMonto] = useState(editar ? String(editar.monto) : '')
  const [fecha, setFecha] = useState(editar?.fecha || hoyISO())
  const [hora, setHora] = useState(editar?.hora || ahoraHM())
  const [nota, setNota] = useState(editar?.nota || '')
  const [borrar, setBorrar] = useState(false)
  const v = Math.round(n(monto))
  const rep = repartoDe(datos, r, v)

  const guardar = (e: React.FormEvent) => {
    e.preventDefault()
    if (v <= 0) return toast('Ingresa el monto del descuento')
    const d: Descuento = { id: editar?.id || nuevoId(), app, monto: v, fecha, hora, nota: nota.trim() }
    setDatos((x) => ({ ...x, descuentos: editar ? x.descuentos.map((y) => (y.id === d.id ? d : y)) : [...x.descuentos, d] }))
    toast(`${editar ? 'Descuento actualizado' : 'Descuento registrado'} · −${clp(v)}`)
    cerrar()
  }

  if (borrar && editar)
    return (
      <Confirmar
        texto={`Se borrará el descuento de ${clp(editar.monto)}.`}
        accion="Borrar"
        cerrar={cerrar}
        si={() => {
          setDatos((x) => ({ ...x, descuentos: x.descuentos.filter((y) => y.id !== editar.id) }))
          toast('Descuento borrado')
        }}
      />
    )

  return (
    <Sheet titulo={editar ? 'Editar descuento' : 'Registrar descuento'} cerrar={cerrar}>
      <form onSubmit={guardar}>
        <p className="muted small" style={{ marginTop: 0 }}>
          Impuesto u otro cobro que la app te descuenta: el semanal de PedidosYa o el del día en Uber. Esa plata nunca te llega, así que se resta de lo que vas juntando.
        </p>
        <div className="seg-app">
          <button type="button" className="uber" aria-pressed={app === 'uber'} onClick={() => setApp('uber')}>
            Uber Eats
          </button>
          <button type="button" className="pya" aria-pressed={app === 'pya'} onClick={() => setApp('pya')}>
            PedidosYa
          </button>
        </div>
        <label className="amount">
          <span>Monto descontado</span>
          <div>
            <em>−$</em>
            <input id="d-monto" type="number" inputMode="numeric" min="1" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="0" autoFocus={!editar} required />
          </div>
        </label>
        <div className="grid2">
          <label className="field">
            <span>Fecha</span>
            <input id="d-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required />
          </label>
          <label className="field">
            <span>Hora</span>
            <input id="d-hora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} required />
          </label>
        </div>
        <label className="field">
          <span>Nota</span>
          <input id="d-nota" type="text" maxLength={60} value={nota} onChange={(e) => setNota(e.target.value)} placeholder={app === 'pya' ? 'Ej: retención semanal' : 'Ej: impuesto del día'} />
        </label>
        {v > 0 && (
          <div className="preview neg">
            <div>
              <span>Se resta de tus bolsillos</span>
              <b className="money">−{clp(v)}</b>
            </div>
            <ul className="calc">
              {rep.partes
                .filter((x) => x.v > 0.5)
                .map((x) => (
                  <li key={x.key}>
                    <span>{x.nombre}</span>
                    <b>−{clp(x.v)}</b>
                  </li>
                ))}
            </ul>
            <div className="preview-meta">Con los % de {rep.fase === 1 ? 'mientras juntas la cuota' : 'cuota lista'}, igual que un pedido.</div>
          </div>
        )}
        <div className="acciones">
          {editar && (
            <button type="button" className="btn danger" onClick={() => setBorrar(true)}>
              Borrar
            </button>
          )}
          <button type="submit" className="btn primary grow">
            Guardar descuento
          </button>
        </div>
      </form>
    </Sheet>
  )
}
