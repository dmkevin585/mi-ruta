import { useEffect, useMemo, useState } from 'react'
import { calcular, type BolsilloKey, type Descuento, type Movimiento, type Pedido } from './lib/engine'
import { motoInfo } from './lib/moto'
import { pedirAlmacenamientoPersistente, useDatos } from './lib/store'
import Inicio from './screens/Inicio'
import Pedidos from './screens/Pedidos'
import Resumen from './screens/Resumen'
import Ajustes from './screens/Ajustes'
import PedidoSheet from './components/PedidoSheet'
import MovimientoSheet from './components/MovimientoSheet'
import BolsilloSheet from './components/BolsilloSheet'
import MotoSheet from './components/MotoSheet'
import DescuentoSheet from './components/DescuentoSheet'
import { Icon } from './components/Icon'

export type Tab = 'inicio' | 'pedidos' | 'resumen' | 'ajustes'
export type Abierto =
  | { tipo: 'pedido'; pedido?: Pedido }
  | { tipo: 'mov'; mov: Movimiento['tipo']; bolsillo?: BolsilloKey; editar?: Movimiento; monto?: number }
  | { tipo: 'bolsillo'; key: BolsilloKey | 'bencina' }
  | { tipo: 'moto' }
  | { tipo: 'descuento'; editar?: Descuento }
  | null

const TABS: Tab[] = ['inicio', 'pedidos', 'resumen', 'ajustes']
const tabDeHash = (): Tab => {
  const h = location.hash.slice(1) as Tab
  return TABS.includes(h) ? h : 'inicio'
}

let toastTimer: ReturnType<typeof setTimeout>
export function toast(msg: string) {
  const el = document.getElementById('toast')
  if (!el) return
  el.textContent = msg
  el.classList.add('on')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => el.classList.remove('on'), 2600)
}

// Chrome en Android avisa cuando la app se puede instalar; guardamos ese aviso para un botón propio.
interface EventoInstalar extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export default function App() {
  const datos = useDatos()
  const [tab, setTab] = useState<Tab>(tabDeHash)
  const [abierto, setAbierto] = useState<Abierto>(null)
  const [evInstalar, setEvInstalar] = useState<EventoInstalar | null>(null)
  const r = useMemo(() => calcular(datos.config, datos.pedidos, datos.movimientos, datos.descuentos), [datos])
  const m = useMemo(() => motoInfo(datos.config, datos.pedidos, datos.movimientos, datos.lecturas), [datos])

  useEffect(() => {
    pedirAlmacenamientoPersistente()
    const onHash = () => {
      setTab(tabDeHash())
      window.scrollTo(0, 0)
    }
    const onInstalar = (e: Event) => {
      e.preventDefault()
      setEvInstalar(e as EventoInstalar)
    }
    const onInstalada = () => {
      setEvInstalar(null)
      toast('App instalada en tu pantalla de inicio')
    }
    addEventListener('hashchange', onHash)
    addEventListener('beforeinstallprompt', onInstalar)
    addEventListener('appinstalled', onInstalada)
    return () => {
      removeEventListener('hashchange', onHash)
      removeEventListener('beforeinstallprompt', onInstalar)
      removeEventListener('appinstalled', onInstalada)
    }
  }, [])

  const instalar = evInstalar
    ? async () => {
        await evInstalar.prompt()
        const { outcome } = await evInstalar.userChoice
        if (outcome === 'accepted') setEvInstalar(null)
      }
    : null

  const ctx: Ctx = { datos, r, m, abrir: setAbierto, instalar }

  return (
    <>
      <main className="app">
        {tab === 'inicio' && <Inicio {...ctx} />}
        {tab === 'pedidos' && <Pedidos {...ctx} />}
        {tab === 'resumen' && <Resumen {...ctx} />}
        {tab === 'ajustes' && <Ajustes {...ctx} />}
      </main>

      <nav className="tabbar" aria-label="Secciones">
        <a href="#inicio" aria-current={tab === 'inicio' ? 'page' : undefined}>
          <Icon n="home" />
          Inicio
        </a>
        <a href="#pedidos" aria-current={tab === 'pedidos' ? 'page' : undefined}>
          <Icon n="list" />
          Pedidos
        </a>
        <button className="fab" type="button" aria-label="Registrar pedido" onClick={() => setAbierto({ tipo: 'pedido' })}>
          <Icon n="plus" />
        </button>
        <a href="#resumen" aria-current={tab === 'resumen' ? 'page' : undefined}>
          <Icon n="chart" />
          Resumen
        </a>
        <a href="#ajustes" aria-current={tab === 'ajustes' ? 'page' : undefined}>
          <Icon n="gear" />
          Ajustes
        </a>
      </nav>

      {abierto?.tipo === 'pedido' && <PedidoSheet pedido={abierto.pedido} r={r} datos={datos} cerrar={() => setAbierto(null)} />}
      {abierto?.tipo === 'mov' && (
        <MovimientoSheet tipo={abierto.mov} bolsillo={abierto.bolsillo} editar={abierto.editar} montoInicial={abierto.monto} datos={datos} m={m} cerrar={() => setAbierto(null)} />
      )}
      {abierto?.tipo === 'bolsillo' && <BolsilloSheet k={abierto.key} {...ctx} cerrar={() => setAbierto(null)} />}
      {abierto?.tipo === 'moto' && <MotoSheet {...ctx} cerrar={() => setAbierto(null)} />}
      {abierto?.tipo === 'descuento' && <DescuentoSheet editar={abierto.editar} datos={datos} r={r} cerrar={() => setAbierto(null)} />}
      <div id="toast" className="toast" role="status" />
    </>
  )
}

export type Ctx = {
  datos: ReturnType<typeof useDatos>
  r: ReturnType<typeof calcular>
  m: ReturnType<typeof motoInfo>
  abrir: (a: Abierto) => void
  instalar: (() => Promise<void>) | null
}
