import { useRef, useState } from 'react'
import { impuestoDe, ingreso, ordenar, type App, type Pedido, type Resultado } from '../lib/engine'
import { nuevoId, setDatos, type Datos } from '../lib/store'
import { ahoraHM, clp, hoyISO, num } from '../lib/format'
import { toast } from '../App'
import { Confirmar, Sheet } from './Sheet'

const n = (s: string) => parseFloat(s.replace(',', '.')) || 0

export default function PedidoSheet({ pedido, r, datos, cerrar }: { pedido?: Pedido; r: Resultado; datos: Datos; cerrar: () => void }) {
  const cfg = datos.config
  const editando = !!pedido
  const auto = cfg.impuestoModo === 'auto'
  const ultimo = ordenar(datos.pedidos).pop()
  const montoRef = useRef<HTMLInputElement>(null)

  const [app, setApp] = useState<App>(pedido?.app || ultimo?.app || 'pya')
  const [monto, setMonto] = useState(pedido ? String(pedido.monto || '') : '')
  const [km, setKm] = useState(pedido?.km ? String(pedido.km) : '')
  const [minutos, setMinutos] = useState(pedido?.minutos ? String(pedido.minutos) : '')
  const [propina, setPropina] = useState(pedido?.propina ? String(pedido.propina) : '')
  const [bono, setBono] = useState(pedido?.bono ? String(pedido.bono) : '')
  // en modo automático el impuesto se calcula solo; impManual guarda un valor escrito a mano
  const [impManual, setImpManual] = useState<string | null>(() => {
    if (!pedido) return null
    if (!auto) return pedido.descuento ? String(pedido.descuento) : ''
    return pedido.descuento === impuestoDe(cfg, pedido.monto, pedido.bono, pedido.propina) ? null : String(pedido.descuento)
  })
  const [fecha, setFecha] = useState(pedido?.fecha || hoyISO())
  const [hora, setHora] = useState(pedido?.hora || ahoraHM())
  const [extra, setExtra] = useState(!!(pedido && (pedido.propina || pedido.bono)))
  const [confirmar, setConfirmar] = useState(false)
  const [guardados, setGuardados] = useState(0)

  const impAuto = impuestoDe(cfg, n(monto), n(bono), n(propina))
  const impuesto = impManual === null ? impAuto : n(impManual)
  const p: Pedido = {
    id: pedido?.id || nuevoId(),
    app,
    monto: n(monto),
    km: n(km),
    minutos: n(minutos),
    propina: n(propina),
    bono: n(bono),
    descuento: Math.max(0, impuesto),
    fecha,
    hora,
  }
  const g = ingreso(p)
  const bencina = Math.min(Math.max(g, 0), p.km * r.costoKm)

  const guardar = (otro: boolean) => {
    if (p.monto + p.propina + p.bono <= 0) {
      toast('Ingresa el monto del pedido')
      montoRef.current?.focus()
      return
    }
    setDatos((d) => ({ ...d, pedidos: editando ? d.pedidos.map((x) => (x.id === p.id ? p : x)) : [...d.pedidos, p] }))
    if (!otro) {
      toast(editando ? 'Pedido actualizado' : `Pedido registrado · ${clp(g)}`)
      cerrar()
      return
    }
    toast(`Guardado · ${clp(g)}. Anota el siguiente`)
    setGuardados((c) => c + 1)
    setMonto('')
    setKm('')
    setMinutos('')
    setPropina('')
    setBono('')
    setImpManual(auto ? null : '')
    if (fecha === hoyISO()) setHora(ahoraHM())
    montoRef.current?.focus()
  }

  if (confirmar)
    return (
      <Confirmar
        texto={`Se eliminará el pedido de ${clp(ingreso(pedido!))}.`}
        accion="Eliminar"
        cerrar={cerrar}
        si={() => {
          setDatos((d) => ({ ...d, pedidos: d.pedidos.filter((x) => x.id !== pedido!.id) }))
          toast('Pedido eliminado')
        }}
      />
    )

  const campo = (id: string, label: string, v: string, set: (s: string) => void, dec = false) => (
    <label className="field">
      <span>{label}</span>
      <input id={id} type="number" inputMode={dec ? 'decimal' : 'numeric'} step={dec ? '0.1' : '1'} min="0" value={v} onChange={(e) => set(e.target.value)} placeholder="0" />
    </label>
  )

  return (
    <Sheet titulo={editando ? 'Editar pedido' : guardados ? `Nuevo pedido · ${guardados} ${guardados === 1 ? 'guardado' : 'guardados'}` : 'Nuevo pedido'} cerrar={cerrar}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          guardar(false)
        }}
      >
        <div className="seg-app">
          <button type="button" className="uber" aria-pressed={app === 'uber'} onClick={() => setApp('uber')}>
            Uber Eats
          </button>
          <button type="button" className="pya" aria-pressed={app === 'pya'} onClick={() => setApp('pya')}>
            PedidosYa
          </button>
        </div>

        <label className="amount">
          <span>{auto ? 'Monto del pedido (antes del impuesto)' : 'Monto del pedido'}</span>
          <div>
            <em>$</em>
            <input ref={montoRef} id="p-monto" type="number" inputMode="numeric" min="0" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="0" autoFocus={!editando} />
          </div>
        </label>

        <div className="grid2">
          {campo('p-km', 'Kilómetros', km, setKm, true)}
          {campo('p-minutos', 'Tiempo (min)', minutos, setMinutos)}
          {!auto && campo('p-desc', 'Impuesto retenido', impManual ?? '', (s) => setImpManual(s))}
        </div>

        {extra ? (
          <div className="grid2">
            {campo('p-propina', 'Propina', propina, setPropina)}
            {campo('p-bono', 'Bono', bono, setBono)}
          </div>
        ) : (
          <button type="button" className="link" onClick={() => setExtra(true)}>
            + Propina o bono
          </button>
        )}

        <div className="grid2">
          <label className="field">
            <span>Fecha</span>
            <input id="p-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required />
          </label>
          <label className="field">
            <span>Hora</span>
            <input id="p-hora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} required />
          </label>
        </div>

        <div className="preview">
          <div>
            <span>Te queda</span>
            <b className="money">{clp(g - bencina)}</b>
          </div>
          <ul className="calc">
            <li>
              <span>Pedido{p.propina || p.bono ? ' + propina y bono' : ''}</span>
              <b>{clp(p.monto + p.propina + p.bono)}</b>
            </li>
            {(auto || p.descuento > 0) && (
              <li>
                <span>
                  Impuesto {auto && impManual === null ? `${num(cfg.impuestoPct, 2)}%` : ''}
                  {auto && (
                    <button type="button" className="mini-link" onClick={() => setImpManual(impManual === null ? String(impAuto) : null)}>
                      {impManual === null ? 'cambiar' : 'usar automático'}
                    </button>
                  )}
                </span>
                {auto && impManual !== null ? (
                  <input className="mini-input" id="p-imp" type="number" inputMode="numeric" min="0" value={impManual} onChange={(e) => setImpManual(e.target.value)} aria-label="Impuesto del pedido" />
                ) : (
                  <b>−{clp(p.descuento)}</b>
                )}
              </li>
            )}
            <li>
              <span>Bencina ({num(p.km, 1)} km × {clp(r.costoKm)})</span>
              <b>−{clp(bencina)}</b>
            </li>
          </ul>
          {(p.km > 0 || p.minutos > 0) && (
            <div className="preview-meta">
              {p.km > 0 && <>{clp(g / p.km)} por km</>}
              {p.km > 0 && p.minutos > 0 && ' · '}
              {p.minutos > 0 && <>{clp(g / (p.minutos / 60))} por hora</>}
            </div>
          )}
        </div>

        <div className="acciones">
          {editando ? (
            <>
              <button type="button" className="btn danger" onClick={() => setConfirmar(true)}>
                Eliminar
              </button>
              <button type="submit" className="btn primary grow">
                Guardar cambios
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn grow" onClick={() => guardar(true)}>
                Guardar y otro
              </button>
              <button type="submit" className="btn primary grow">
                Registrar
              </button>
            </>
          )}
        </div>
      </form>
    </Sheet>
  )
}
