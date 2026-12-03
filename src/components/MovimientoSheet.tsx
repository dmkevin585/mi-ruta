import { useState } from 'react'
import { BOLSILLOS, type BolsilloKey, type Movimiento } from '../lib/engine'
import type { MotoInfo } from '../lib/moto'
import { nuevoId, setDatos, type Datos } from '../lib/store'
import { clp, hoyISO, num } from '../lib/format'
import { toast } from '../App'
import { Confirmar, Sheet } from './Sheet'

const TITULO = { bencina: 'Cargar bencina', cuota: 'Pagar cuota', gasto: 'Registrar gasto' }
const n = (s: string) => parseFloat(s.replace(',', '.')) || 0

export default function MovimientoSheet({
  tipo,
  bolsillo,
  editar,
  montoInicial,
  datos,
  m,
  cerrar,
}: {
  tipo: Movimiento['tipo']
  bolsillo?: BolsilloKey
  editar?: Movimiento
  montoInicial?: number
  datos: Datos
  m: MotoInfo
  cerrar: () => void
}) {
  const [monto, setMonto] = useState(editar ? String(editar.monto) : montoInicial ? String(Math.round(montoInicial)) : '')
  const [litros, setLitros] = useState(editar?.litros ? String(editar.litros) : '')
  const [odometro, setOdometro] = useState(editar?.odometro ? String(editar.odometro) : '')
  const [b, setB] = useState<BolsilloKey>(editar?.bolsillo || (bolsillo && bolsillo !== 'cuota' ? bolsillo : 'mant'))
  const [fecha, setFecha] = useState(editar?.fecha || hoyISO())
  const [nota, setNota] = useState(editar?.nota || '')
  const [borrar, setBorrar] = useState(false)

  const guardar = (e: React.FormEvent) => {
    e.preventDefault()
    const v = n(monto)
    if (v <= 0) return toast('Ingresa el monto')
    const mov: Movimiento = { id: editar?.id || nuevoId(), tipo, monto: Math.round(v), fecha, nota: nota.trim() }
    if (tipo === 'bencina') {
      if (litros) mov.litros = n(litros) || undefined
      if (odometro) mov.odometro = Math.round(n(odometro)) || undefined
    }
    if (tipo === 'gasto') mov.bolsillo = b
    setDatos((d) => ({ ...d, movimientos: editar ? d.movimientos.map((x) => (x.id === mov.id ? mov : x)) : [...d.movimientos, mov] }))
    toast(`${editar ? 'Movimiento actualizado' : TITULO[tipo]} · ${clp(mov.monto)}`)
    cerrar()
  }

  if (borrar && editar)
    return (
      <Confirmar
        texto={`Se borrará este movimiento de ${clp(editar.monto)}.`}
        accion="Borrar"
        cerrar={cerrar}
        si={() => {
          setDatos((d) => ({ ...d, movimientos: d.movimientos.filter((x) => x.id !== editar.id) }))
          toast('Movimiento borrado')
        }}
      />
    )

  const precioLitro = n(litros) > 0 && n(monto) > 0 ? n(monto) / n(litros) : null

  return (
    <Sheet titulo={editar ? `Editar: ${TITULO[tipo].toLowerCase()}` : TITULO[tipo]} cerrar={cerrar}>
      <form onSubmit={guardar}>
        <label className="amount">
          <span>{tipo === 'cuota' ? 'Monto que sale del bolsillo Cuota' : 'Monto'}</span>
          <div>
            <em>$</em>
            <input id="m-monto" type="number" inputMode="numeric" min="1" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="0" autoFocus={!editar && !montoInicial} required />
          </div>
        </label>
        {tipo === 'cuota' && (
          <p className="note">Si pagaste una parte con otra plata, anota solo lo que sale de este bolsillo. La cuota del mes queda marcada como pagada igual.</p>
        )}
        <div className="grid2">
          {tipo === 'bencina' && (
            <>
              <label className="field">
                <span>Litros (opcional)</span>
                <input id="m-litros" type="number" inputMode="decimal" step="0.01" min="0" value={litros} onChange={(e) => setLitros(e.target.value)} placeholder="0" />
              </label>
              <label className="field">
                <span>Kilometraje de la moto</span>
                <input id="m-odo" type="number" inputMode="numeric" min="0" value={odometro} onChange={(e) => setOdometro(e.target.value)} placeholder={m.actual ? `aprox. ${num(m.actual)}` : 'Ej: 12500'} />
              </label>
            </>
          )}
          {tipo === 'gasto' && (
            <label className="field">
              <span>Sale de</span>
              <select id="m-bolsillo" value={b} onChange={(e) => setB(e.target.value as BolsilloKey)}>
                {BOLSILLOS.filter((x) => x.key !== 'cuota').map((x) => (
                  <option key={x.key} value={x.key}>
                    {x.nombre}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="field">
            <span>Fecha</span>
            <input id="m-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required />
          </label>
          <label className="field">
            <span>Nota</span>
            <input id="m-nota" type="text" maxLength={60} value={nota} onChange={(e) => setNota(e.target.value)} placeholder={tipo === 'gasto' ? 'Ej: cambio de aceite' : ''} />
          </label>
        </div>
        {tipo === 'bencina' && (
          <p className="muted small">
            {precioLitro ? `${clp(precioLitro)} por litro. ` : ''}Anotar el kilometraje es opcional: con él la app calcula tus km por litro y te avisa las mantenciones.
          </p>
        )}
        {tipo === 'cuota' && datos.config.cuota > 0 && <p className="muted small">Tu cuota mensual es {clp(datos.config.cuota)}.</p>}
        <div className="acciones">
          {editar && (
            <button type="button" className="btn danger" onClick={() => setBorrar(true)}>
              Borrar
            </button>
          )}
          <button type="submit" className="btn primary grow">
            Guardar
          </button>
        </div>
      </form>
    </Sheet>
  )
}
