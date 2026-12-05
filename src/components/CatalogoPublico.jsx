import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import {
  ShoppingCart, Plus, Minus, Search, X, Package,
  Send, ChevronLeft, ChevronRight
} from 'lucide-react'

const formatoPeso = (valor) =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0
  }).format(Number(valor) || 0)

export default function CatalogoPublico({ tiendaId }) {
  const [tienda, setTienda] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [busqueda, setBusqueda] = useState('')
  const [catFiltro, setCatFiltro] = useState('Todas')
  const [orden, setOrden] = useState('recientes')
  const [carrito, setCarrito] = useState([])
  const [verCarrito, setVerCarrito] = useState(false)
  const [visor, setVisor] = useState(null) // { producto, idx }
  const [nombreCliente, setNombreCliente] = useState('')

  useEffect(() => {
    supabase
      .from('catalogo_publico')
      .select('*')
      .eq('user_id', tiendaId)
      .maybeSingle()
      .then(({ data }) => {
        setTienda(data)
        setCargando(false)
      })
  }, [tiendaId])

  if (cargando) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600">
        Cargando catálogo...
      </div>
    )
  }

  if (!tienda) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6 text-center">
        <div className="bg-white p-6 rounded-2xl border max-w-sm">
          <Package size={40} className="mx-auto text-slate-400 mb-2" />
          <h1 className="font-bold text-lg text-slate-800">Catálogo no disponible</h1>
          <p className="text-sm text-slate-500 mt-1">
            Verifica el enlace con el vendedor.
          </p>
        </div>
      </div>
    )
  }

  const productosDisponibles = (tienda.productos || []).filter((p) => Number(p.stock) > 0)
  const categorias = ['Todas', ...(tienda.categorias || [])]

  const productosFiltrados = productosDisponibles
    .filter((p) => {
      const okCat = catFiltro === 'Todas' || p.categoria === catFiltro
      const okTxt = p.nombre.toLowerCase().includes(busqueda.toLowerCase())
      return okCat && okTxt
    })
    .sort((a, b) => {
      if (orden === 'menor') return Number(a.precio) - Number(b.precio)
      if (orden === 'mayor') return Number(b.precio) - Number(a.precio)
      return Number(b.id) - Number(a.id)
    })

  const agregar = (p) => {
    const stockMax = Number(p.stock) || 0
    if (stockMax <= 0) return
    const existe = carrito.find((c) => c.id === p.id)
    if (existe) {
      if (existe.qty >= stockMax) return
      setCarrito(
        carrito.map((c) =>
          c.id === p.id ? { ...c, qty: Math.min(stockMax, c.qty + 1) } : c
        )
      )
    } else {
      setCarrito([...carrito, { ...p, qty: 1 }])
    }
  }

  const cambiarQty = (id, delta) => {
    setCarrito(
      carrito
        .map((c) => {
          if (c.id !== id) return c
          const stockMax = Number(c.stock) || 1
          const nuevaQty = Math.min(stockMax, c.qty + delta)
          return { ...c, qty: nuevaQty }
        })
        .filter((c) => c.qty > 0)
    )
  }

  const abrirVisor = (p) => {
    const lista = p.fotos?.length ? p.fotos : p.foto ? [p.foto] : []
    if (!lista.length) return
    setVisor({ producto: p, fotos: lista, idx: 0 })
  }

  const totalItems = carrito.reduce((acc, i) => acc + i.qty, 0)
  const totalPrecio = carrito.reduce((acc, i) => acc + i.precio * i.qty, 0)

  const enviarPedidoWhatsapp = () => {
    if (carrito.length === 0) return
    const lineas = carrito.map(
      (i) => `• ${i.qty}x *${i.nombre}* — ${formatoPeso(i.precio * i.qty)}`
    )
    const saludo = nombreCliente.trim()
      ? `Hola *${tienda.nombre_negocio}*, soy *${nombreCliente.trim()}*. Quiero hacer este pedido:`
      : `Hola *${tienda.nombre_negocio}*, quiero hacer este pedido:`
    const texto = `${saludo}\n\n${lineas.join('\n')}\n\n*Total estimado: ${formatoPeso(
      totalPrecio
    )}*`
    const tel = String(tienda.whatsapp || '').replace(/\D/g, '')
    const url = tel
      ? `https://wa.me/57${tel}?text=${encodeURIComponent(texto)}`
      : `https://wa.me/?text=${encodeURIComponent(texto)}`
    window.open(url, '_blank')
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-24">
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {tienda.logo && (
            <img src={tienda.logo} alt="Logo" className="w-10 h-10 rounded-xl object-cover" />
          )}
          <div>
            <h1 className="font-bold text-lg text-emerald-600 leading-tight">
              {tienda.nombre_negocio || 'Catálogo'}
            </h1>
            <p className="text-xs text-slate-500">Catálogo en línea</p>
          </div>
        </div>
        <button
          onClick={() => setVerCarrito(true)}
          className="relative px-3.5 py-2 rounded-xl bg-emerald-600 text-white font-semibold text-sm inline-flex items-center gap-2"
        >
          <ShoppingCart size={18} />
          <span>{formatoPeso(totalPrecio)}</span>
          {totalItems > 0 && (
            <span className="absolute -top-2 -right-2 bg-red-600 text-white text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center">
              {totalItems}
            </span>
          )}
        </button>
      </header>

      <main className="max-w-3xl mx-auto p-4 space-y-3">
        <div className="relative">
          <Search size={18} className="absolute left-3 top-3 text-slate-400" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar producto..."
            className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select
            value={catFiltro}
            onChange={(e) => setCatFiltro(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium"
          >
            {categorias.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'Todas' ? 'Categoría: Todas' : cat}
              </option>
            ))}
          </select>

          <select
            value={orden}
            onChange={(e) => setOrden(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium"
          >
            <option value="recientes">Ordenar: Recientes</option>
            <option value="menor">Menor precio</option>
            <option value="mayor">Mayor precio</option>
          </select>
        </div>

        {productosFiltrados.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-2xl border text-slate-500 text-sm">
            No hay productos disponibles en esta categoría.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {productosFiltrados.map((p) => {
              const foto = p.fotos?.[0] || p.foto
              const enCarrito = carrito.find((c) => c.id === p.id)
              const stockMax = Number(p.stock) || 0
              const alLimite = enCarrito && enCarrito.qty >= stockMax
              return (
                <div
                  key={p.id}
                  className="bg-white rounded-2xl p-3 border border-slate-200 flex flex-col justify-between"
                >
                  <div onClick={() => abrirVisor(p)} className="cursor-pointer">
                    {foto ? (
                      <img
                        src={foto}
                        alt={p.nombre}
                        className="w-full h-32 object-contain rounded-xl mb-2 bg-slate-50"
                      />
                    ) : (
                      <div className="w-full h-28 rounded-xl bg-slate-100 mb-2 flex items-center justify-center text-slate-400">
                        <Package size={28} />
                      </div>
                    )}
                    <span className="text-[11px] text-slate-500">{p.categoria}</span>
                    <h3 className="font-semibold text-sm leading-tight">{p.nombre}</h3>
                    <div className="flex justify-between items-center mt-1">
                      <p className="font-bold text-emerald-600">{formatoPeso(p.precio)}</p>
                      <span className="text-[11px] text-slate-500">Disp: {stockMax}</span>
                    </div>
                  </div>

                  {enCarrito ? (
                    <div className="mt-2 space-y-1">
                      <div className="flex items-center justify-between bg-emerald-50 rounded-xl p-1">
                        <button
                          onClick={() => cambiarQty(p.id, -1)}
                          className="p-1.5 rounded-lg bg-white text-emerald-700"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="font-bold text-sm text-emerald-700">{enCarrito.qty}</span>
                        <button
                          disabled={alLimite}
                          onClick={() => cambiarQty(p.id, 1)}
                          className={`p-1.5 rounded-lg ${
                            alLimite
                              ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                              : 'bg-white text-emerald-700'
                          }`}
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                      {alLimite && (
                        <p className="text-[10px] text-center text-amber-600 font-semibold">
                          Máx. disponible: {stockMax}
                        </p>
                      )}
                    </div>
                  ) : (
                    <button
                      onClick={() => agregar(p)}
                      className="mt-2 w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                    >
                      + Agregar
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </main>

      {/* VISOR DE FOTOS A PANTALLA COMPLETA (SIN RECORTES) */}
      {visor && (
        <div
          onClick={() => setVisor(null)}
          className="fixed inset-0 z-50 bg-black/95 flex flex-col justify-between p-4"
        >
          <div className="flex justify-between items-center text-white">
            <div>
              <h3 className="font-bold text-base">{visor.producto.nombre}</h3>
              <p className="text-xs text-slate-300">
                Foto {visor.idx + 1} de {visor.fotos.length} • {formatoPeso(visor.producto.precio)}
              </p>
            </div>
            <button
              onClick={() => setVisor(null)}
              className="p-2 rounded-full bg-white/20 text-white"
            >
              <X size={22} />
            </button>
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex-1 flex items-center justify-center my-2"
          >
            {visor.fotos.length > 1 && (
              <button
                onClick={() =>
                  setVisor({
                    ...visor,
                    idx: (visor.idx - 1 + visor.fotos.length) % visor.fotos.length
                  })
                }
                className="absolute left-1 p-2 rounded-full bg-white/20 text-white"
              >
                <ChevronLeft size={24} />
              </button>
            )}

            <img
              src={visor.fotos[visor.idx]}
              alt={visor.producto.nombre}
              className="max-w-full max-h-[75vh] object-contain rounded-xl"
            />

            {visor.fotos.length > 1 && (
              <button
                onClick={() =>
                  setVisor({
                    ...visor,
                    idx: (visor.idx + 1) % visor.fotos.length
                  })
                }
                className="absolute right-1 p-2 rounded-full bg-white/20 text-white"
              >
                <ChevronRight size={24} />
              </button>
            )}
          </div>

          <div onClick={(e) => e.stopPropagation()} className="flex justify-center">
            <button
              onClick={() => {
                agregar(visor.producto)
                setVisor(null)
              }}
              className="w-full max-w-sm py-3 rounded-xl bg-emerald-600 text-white font-bold text-sm"
            >
              + Agregar al carrito ({formatoPeso(visor.producto.precio)})
            </button>
          </div>
        </div>
      )}

      {/* MODAL CARRITO */}
      {verCarrito && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base">Tu carrito ({totalItems})</h3>
              <button onClick={() => setVerCarrito(false)}>
                <X size={20} />
              </button>
            </div>

            {carrito.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                Aún no has agregado productos.
              </p>
            ) : (
              <>
                <div className="space-y-2">
                  {carrito.map((item) => {
                    const stockMax = Number(item.stock) || 1
                    const alLimite = item.qty >= stockMax
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between text-sm border-b pb-2"
                      >
                        <div>
                          <p className="font-semibold">{item.nombre}</p>
                          <p className="text-xs text-slate-500">
                            {formatoPeso(item.precio)} c/u • Disp: {stockMax}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => cambiarQty(item.id, -1)}
                            className="p-1 rounded-lg bg-slate-100"
                          >
                            <Minus size={14} />
                          </button>
                          <span className="font-bold w-5 text-center">{item.qty}</span>
                          <button
                            disabled={alLimite}
                            onClick={() => cambiarQty(item.id, 1)}
                            className={`p-1 rounded-lg ${
                              alLimite
                                ? 'bg-slate-100 text-slate-300 cursor-not-allowed'
                                : 'bg-slate-100'
                            }`}
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>

                <input
                  value={nombreCliente}
                  onChange={(e) => setNombreCliente(e.target.value)}
                  placeholder="Tu nombre (opcional)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />

                <div className="flex justify-between items-center text-lg font-bold pt-1">
                  <span>Total:</span>
                  <span className="text-emerald-600">{formatoPeso(totalPrecio)}</span>
                </div>

                <button
                  onClick={enviarPedidoWhatsapp}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2"
                >
                  <Send size={16} /> Comprar por WhatsApp
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
