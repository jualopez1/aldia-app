import { useEffect, useState, useRef } from 'react'
import { supabase, celularAEmail, pinAPassword } from './lib/supabase'
import { cargarDatosNegocio, guardarDatosNegocio } from './lib/sync'
import ReciboCaja from './components/ReciboCaja'
import GestorFotos from './components/GestorFotos'
import Prestamos from './components/Prestamos'
import {
  Sun, Moon, LogOut, Store, Phone, Lock, ShieldQuestion,
  ShoppingCart, Package, Users, BarChart3, Plus, Minus,
  Trash2, Search, Share2, Printer, Upload, X, Wifi, WifiOff,
  Edit3, Cloud, CloudOff, KeyRound, User, FolderPlus,
  TrendingDown, AlertTriangle, Send
} from 'lucide-react'

const formatoPeso = (valor) =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0
  }).format(Number(valor) || 0)

const comprimirLogo = (file) =>
  new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const max = 300
        const scale = Math.min(1, max / Math.max(img.width, img.height))
        canvas.width = img.width * scale
        canvas.height = img.height * scale
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/png', 0.8))
      }
      img.src = e.target.result
    }
    reader.readAsDataURL(file)
  })

const CATEGORIAS_INICIALES = ['General', 'Sábanas 1,40', 'Sábanas 1,60', 'Sábanas 2 m', 'Toallas']

export default function App() {
  const [dark, setDark] = useState(() => localStorage.getItem('aldia_dark') === 'true')
  const [online, setOnline] = useState(navigator.onLine)
  const [sincronizado, setSincronizado] = useState(true)
  const [user, setUser] = useState(null)
  const [cargando, setCargando] = useState(true)
  const datosCargadosRef = useRef(false)

  // Auth
  const [modoAuth, setModoAuth] = useState('login')
  const [negocio, setNegocio] = useState('')
  const [celular, setCelular] = useState('')
  const [pin, setPin] = useState('')
  const [respuesta, setRespuesta] = useState('')
  const [errorAuth, setErrorAuth] = useState('')
  const [enviandoAuth, setEnviandoAuth] = useState(false)

  // Modal Cuenta (Perfil, Logo, PIN)
  const [modalCuenta, setModalCuenta] = useState(false)
  const [nombreNegocio, setNombreNegocio] = useState('')
  const [nuevoPin, setNuevoPin] = useState('')
  const [mensajeCuenta, setMensajeCuenta] = useState('')

  // Navegación (4 módulos)
  const [tab, setTab] = useState('vender')
  const [subTabClientes, setSubTabClientes] = useState('cartera')

  // Datos del negocio
  const [categorias, setCategorias] = useState(CATEGORIAS_INICIALES)
  const [productos, setProductos] = useState([])
  const [ventas, setVentas] = useState([])
  const [cartera, setCartera] = useState([])
  const [prestamos, setPrestamos] = useState([])
  const [gastos, setGastos] = useState([])
  const [logoNegocio, setLogoNegocio] = useState('')
  const [contadorRecibo, setContadorRecibo] = useState(1)

  // Estado Ventas (POS)
  const [busqueda, setBusqueda] = useState('')
  const [catFiltro, setCatFiltro] = useState('Todas')
  const [carrito, setCarrito] = useState([])
  const [descuento, setDescuento] = useState('')
  const [metodoPago, setMetodoPago] = useState('efectivo')
  const [abonoInicial, setAbonoInicial] = useState('')
  const [clienteNombre, setClienteNombre] = useState('')
  const [clienteTel, setClienteTel] = useState('')
  const [diasPlazo, setDiasPlazo] = useState('15')
  const [reciboActual, setReciboActual] = useState(null)

  // Modal Venta Libre
  const [modalLibre, setModalLibre] = useState(false)
  const [libreNombre, setLibreNombre] = useState('')
  const [librePrecio, setLibrePrecio] = useState('')

  // Estado Inventario
  const [busquedaInv, setBusquedaInv] = useState('')
  const [catFiltroInv, setCatFiltroInv] = useState('Todas')
  const [modalProducto, setModalProducto] = useState(false)
  const [modalCategorias, setModalCategorias] = useState(false)
  const [nuevaCat, setNuevaCat] = useState('')
  const [editId, setEditId] = useState(null)
  const [prodNombre, setProdNombre] = useState('')
  const [prodCat, setProdCat] = useState('General')
  const [prodPrecio, setProdPrecio] = useState('')
  const [prodStock, setProdStock] = useState('')
  const [prodFotos, setProdFotos] = useState([])

  // Estado Abonos Cartera
  const [abonoId, setAbonoId] = useState(null)
  const [montoAbono, setMontoAbono] = useState('')

  // Estado Gastos
  const [gastoConcepto, setGastoConcepto] = useState('')
  const [gastoMonto, setGastoMonto] = useState('')

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('aldia_dark', String(dark))
  }, [dark])

  useEffect(() => {
    const alConectar = () => {
      setOnline(true)
      if (user && datosCargadosRef.current) {
        guardarDatosNegocio(user.id, {
          nombreNegocio, categorias, productos, ventas, cartera, prestamos, gastos, logoNegocio, contadorRecibo
        }).then((r) => setSincronizado(r.sincronizado))
      }
    }
    const alDesconectar = () => {
      setOnline(false)
      setSincronizado(false)
    }
    window.addEventListener('online', alConectar)
    window.addEventListener('offline', alDesconectar)
    return () => {
      window.removeEventListener('online', alConectar)
      window.removeEventListener('offline', alDesconectar)
    }
  }, [user, nombreNegocio, categorias, productos, ventas, cartera, prestamos, gastos, logoNegocio, contadorRecibo])

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null)
      setCargando(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user ?? null)
    })
    return () => subscription.unsubscribe()
  }, [])

  // Cargar datos desde Supabase / LocalStorage
  useEffect(() => {
    if (!user) {
      datosCargadosRef.current = false
      return
    }
    cargarDatosNegocio(user.id).then(({ datos }) => {
      const metaNombre = user?.user_metadata?.nombre_negocio || ''
      const metaLimpio = metaNombre === 'Mi Negocio' ? '' : metaNombre
      if (datos) {
        setNombreNegocio(datos.nombreNegocio ?? metaLimpio)
        if (datos.categorias?.length) setCategorias(datos.categorias)
        if (datos.productos) setProductos(datos.productos)
        if (datos.ventas) setVentas(datos.ventas)
        if (datos.cartera) setCartera(datos.cartera)
        if (datos.prestamos) setPrestamos(datos.prestamos)
        if (datos.gastos) setGastos(datos.gastos)
        if (datos.logoNegocio) setLogoNegocio(datos.logoNegocio)
        if (datos.contadorRecibo) setContadorRecibo(datos.contadorRecibo)
      } else {
        setNombreNegocio(metaLimpio)
      }
      datosCargadosRef.current = true
    })
  }, [user])

  // Guardar y sincronizar automáticamente cada cambio
  useEffect(() => {
    if (!user || !datosCargadosRef.current) return
    const temporizador = setTimeout(() => {
      guardarDatosNegocio(user.id, {
        nombreNegocio, categorias, productos, ventas, cartera, prestamos, gastos, logoNegocio, contadorRecibo
      }).then((res) => setSincronizado(res.sincronizado))
    }, 600)
    return () => clearTimeout(temporizador)
  }, [user, nombreNegocio, categorias, productos, ventas, cartera, prestamos, gastos, logoNegocio, contadorRecibo])

  const generarNumeroRecibo = (num) => `RC-${String(num).padStart(3, '0')}`
  const nombreMostrado = nombreNegocio.trim() || 'AlDía'

  const handleAuth = async (e) => {
    e.preventDefault()
    setErrorAuth('')
    if (pin.trim().length < 4) {
      setErrorAuth('El PIN debe tener al menos 4 números.')
      return
    }
    setEnviandoAuth(true)
    try {
      const email = celularAEmail(celular)
      const password = pinAPassword(pin)
      if (modoAuth === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              nombre_negocio: negocio.trim(),
              celular: celular.trim(),
              respuesta_seguridad: respuesta.trim()
            }
          }
        })
        if (error) throw error
      }
    } catch (err) {
      setErrorAuth(err.message || 'Error al iniciar sesión. Revisa tu celular y PIN.')
    } finally {
      setEnviandoAuth(false)
    }
  }

  const guardarCuenta = async (e) => {
    e.preventDefault()
    setMensajeCuenta('')
    if (nuevoPin.trim()) {
      if (nuevoPin.trim().length < 4) {
        setMensajeCuenta('El nuevo PIN debe tener mínimo 4 números.')
        return
      }
      const { error } = await supabase.auth.updateUser({
        password: pinAPassword(nuevoPin)
      })
      if (error) {
        setMensajeCuenta('No se pudo actualizar el PIN. Intenta con internet.')
        return
      }
      setNuevoPin('')
    }
    setMensajeCuenta('¡Datos de cuenta actualizados!')
  }

  const cerrarSesion = async () => {
    await supabase.auth.signOut()
  }

  // --- INVENTARIO ---
  const agregarCategoria = () => {
    const limpia = nuevaCat.trim()
    if (!limpia || categorias.some((c) => c.toLowerCase() === limpia.toLowerCase())) return
    setCategorias([...categorias, limpia])
    setNuevaCat('')
  }

  const eliminarCategoria = (cat) => {
    if (cat === 'General') return
    setCategorias(categorias.filter((c) => c !== cat))
  }

  const abrirNuevoProducto = () => {
    setEditId(null)
    setProdNombre('')
    setProdCat('General')
    setProdPrecio('')
    setProdStock('')
    setProdFotos([])
    setModalProducto(true)
  }

  const editarProducto = (p) => {
    setEditId(p.id)
    setProdNombre(p.nombre)
    setProdCat(p.categoria)
    setProdPrecio(String(p.precio))
    setProdStock(String(p.stock))
    setProdFotos(p.fotos?.length ? p.fotos : p.foto ? [p.foto] : [])
    setModalProducto(true)
  }

  const guardarProducto = (e) => {
    e.preventDefault()
    if (!prodNombre.trim() || !prodPrecio) return
    const fotoPrincipal = prodFotos[0] || ''

    if (editId) {
      setProductos(
        productos.map((p) =>
          p.id === editId
            ? {
                ...p,
                nombre: prodNombre.trim(),
                categoria: prodCat,
                precio: Number(prodPrecio),
                stock: Number(prodStock) || 0,
                foto: fotoPrincipal,
                fotos: prodFotos
              }
            : p
        )
      )
      setEditId(null)
    } else {
      setProductos([
        {
          id: Date.now().toString(),
          nombre: prodNombre.trim(),
          categoria: prodCat,
          precio: Number(prodPrecio),
          stock: Number(prodStock) || 0,
          foto: fotoPrincipal,
          fotos: prodFotos
        },
        ...productos
      ])
    }
    setProdNombre('')
    setProdPrecio('')
    setProdStock('')
    setProdFotos([])
    setModalProducto(false)
  }

  const eliminarProducto = (id) => {
    setProductos(productos.filter((p) => p.id !== id))
  }

  const pedirProveedorWhatsapp = (p) => {
    const texto = `Hola, te escribe *${nombreMostrado}*. Necesito surtir el producto *${p.nombre}* (${p.categoria}). Actualmente me quedan ${p.stock} unidades. ¿Tienes disponibilidad?`
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank')
  }

  // --- VENTAS ---
  const agregarAlCarrito = (prod) => {
    const existe = carrito.find((c) => c.id === prod.id)
    if (existe) {
      setCarrito(carrito.map((c) => (c.id === prod.id ? { ...c, qty: c.qty + 1 } : c)))
    } else {
      setCarrito([...carrito, { ...prod, qty: 1 }])
    }
  }

  const agregarVentaLibre = (e) => {
    e.preventDefault()
    const precioNum = Number(librePrecio)
    if (!libreNombre.trim() || !precioNum || precioNum <= 0) return
    setCarrito([
      ...carrito,
      {
        id: `libre-${Date.now()}`,
        nombre: libreNombre.trim(),
        precio: precioNum,
        qty: 1,
        esLibre: true
      }
    ])
    setLibreNombre('')
    setLibrePrecio('')
    setModalLibre(false)
  }

  const compartirCatalogoWhatsapp = () => {
    const disponibles = productos.filter((p) => p.stock > 0)
    if (disponibles.length === 0) {
      alert('No tienes productos con stock disponible para compartir.')
      return
    }
    const lineas = disponibles.map(
      (p) => `• *${p.nombre}* (${p.categoria}) — ${formatoPeso(p.precio)}`
    )
    const texto = `✨ *Catálogo disponible - ${nombreMostrado}* ✨\n\n${lineas.join(
      '\n'
    )}\n\n📲 Escríbeme para hacer tu pedido.`
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank')
  }

  const cambiarQty = (id, delta) => {
    setCarrito(
      carrito
        .map((c) => (c.id === id ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    )
  }

  const subtotal = carrito.reduce((acc, item) => acc + item.precio * item.qty, 0)
  const descNum = Math.min(subtotal, Math.max(0, Number(descuento) || 0))
  const totalVenta = subtotal - descNum

  const clientesConocidos = Array.from(
    new Map(
      [...cartera, ...ventas]
        .filter((x) => x.cliente && x.cliente !== 'Cliente general')
        .map((x) => [x.cliente.toLowerCase(), { nombre: x.cliente, telefono: x.telefono || '' }])
    ).values()
  )

  const deudaClienteActual = clienteNombre.trim()
    ? cartera
        .filter((c) => c.cliente.toLowerCase() === clienteNombre.trim().toLowerCase())
        .reduce((acc, c) => acc + Math.max(0, c.total - c.abonado), 0)
    : 0

  const registrarVenta = () => {
    if (carrito.length === 0) return
    if (metodoPago === 'fiado' && !clienteNombre.trim()) {
      alert('Escribe el nombre del cliente para guardar en Cartera.')
      return
    }

    const ahora = new Date()
    const fechaVenc = new Date(ahora)
    fechaVenc.setDate(fechaVenc.getDate() + (Number(diasPlazo) || 15))

    const pagadoHoy =
      metodoPago === 'fiado'
        ? Math.min(totalVenta, Math.max(0, Number(abonoInicial) || 0))
        : totalVenta
    const saldoPendiente = Math.max(0, totalVenta - pagadoHoy)
    const numRecibo = generarNumeroRecibo(contadorRecibo)

    const itemsLimpios = carrito.map((i) => ({
      id: i.id,
      nombre: i.nombre,
      qty: i.qty,
      precio: i.precio
    }))

    const nuevaVenta = {
      id: Date.now().toString(),
      numero: numRecibo,
      fecha: ahora.toISOString(),
      vencimiento: saldoPendiente > 0 ? fechaVenc.toISOString() : null,
      items: itemsLimpios,
      subtotal,
      descuento: descNum,
      total: totalVenta,
      abonadoHoy: pagadoHoy,
      saldoPendiente,
      metodo: metodoPago,
      cliente: clienteNombre.trim() || 'Cliente general',
      telefono: clienteTel.trim()
    }

    setProductos(
      productos.map((p) => {
        const vendido = carrito.find((c) => !c.esLibre && c.id === p.id)
        return vendido ? { ...p, stock: Math.max(0, p.stock - vendido.qty) } : p
      })
    )

    setVentas([nuevaVenta, ...ventas])
    setContadorRecibo(contadorRecibo + 1)

    if (metodoPago === 'fiado' && saldoPendiente > 0) {
      const nuevaDeuda = {
        id: nuevaVenta.id,
        cliente: clienteNombre.trim(),
        telefono: clienteTel.trim(),
        concepto: itemsLimpios.map((i) => `${i.qty}x ${i.nombre}`).join(', '),
        total: totalVenta,
        abonado: pagadoHoy,
        fecha: ahora.toISOString(),
        vencimiento: fechaVenc.toISOString(),
        abonos: pagadoHoy > 0 ? [{ fecha: ahora.toISOString(), monto: pagadoHoy }] : []
      }
      setCartera([nuevaDeuda, ...cartera])
    }

    setReciboActual(nuevaVenta)
    setCarrito([])
    setDescuento('')
    setAbonoInicial('')
    setClienteNombre('')
    setClienteTel('')
    setMetodoPago('efectivo')
  }

  // --- CARTERA ---
  const registrarAbono = (id) => {
    const val = Number(montoAbono)
    if (!val || val <= 0) return

    const clienteObj = cartera.find((c) => c.id === id)
    if (!clienteObj) return

    const nuevoAbonado = Math.min(clienteObj.total, clienteObj.abonado + val)
    const nuevoSaldo = Math.max(0, clienteObj.total - nuevoAbonado)
    const numRecibo = generarNumeroRecibo(contadorRecibo)

    setCartera(
      cartera.map((c) =>
        c.id === id
          ? {
              ...c,
              abonado: nuevoAbonado,
              abonos: [...c.abonos, { fecha: new Date().toISOString(), monto: val }]
            }
          : c
      )
    )
    setContadorRecibo(contadorRecibo + 1)

    setReciboActual({
      id: Date.now().toString(),
      numero: numRecibo,
      fecha: new Date().toISOString(),
      vencimiento: nuevoSaldo > 0 ? clienteObj.vencimiento : null,
      cliente: clienteObj.cliente,
      telefono: clienteObj.telefono,
      concepto: `Abono a cuenta: ${clienteObj.concepto || 'Compra fiada'}`,
      total: clienteObj.total,
      abonadoHoy: val,
      saldoPendiente: nuevoSaldo
    })

    setAbonoId(null)
    setMontoAbono('')
  }

  const cobrarWhatsapp = (c) => {
    const saldo = c.total - c.abonado
    const texto = `Hola ${c.cliente}, te saluda *${nombreMostrado}*. Te recordamos tu saldo pendiente de *${formatoPeso(
      saldo
    )}* con fecha límite ${new Date(c.vencimiento).toLocaleDateString('es-CO')}. ¡Muchas gracias!`
    const tel = c.telefono ? c.telefono.replace(/\D/g, '') : ''
    const url = tel
      ? `https://wa.me/57${tel}?text=${encodeURIComponent(texto)}`
      : `https://wa.me/?text=${encodeURIComponent(texto)}`
    window.open(url, '_blank')
  }

  // --- GASTOS ---
  const registrarGasto = (e) => {
    e.preventDefault()
    const montoNum = Number(gastoMonto)
    if (!gastoConcepto.trim() || !montoNum || montoNum <= 0) return
    setGastos([
      {
        id: Date.now().toString(),
        concepto: gastoConcepto.trim(),
        monto: montoNum,
        fecha: new Date().toISOString()
      },
      ...gastos
    ])
    setGastoConcepto('')
    setGastoMonto('')
  }

  const eliminarGasto = (id) => {
    setGastos(gastos.filter((g) => g.id !== id))
  }

  if (cargando) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300">
        Cargando AlDía...
      </div>
    )
  }

  // --- PANTALLA LOGIN / REGISTRO ---
  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-lg p-6 border border-slate-200 dark:border-slate-800">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h1 className="text-2xl font-bold text-emerald-600">AlDía</h1>
              <p className="text-sm text-slate-500">Tu negocio fácil y ordenado</p>
            </div>
            <button
              onClick={() => setDark(!dark)}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              {dark ? <Sun size={20} /> : <Moon size={20} />}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 mb-6 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setModoAuth('login')}
              className={`py-2 rounded-lg font-semibold text-sm ${
                modoAuth === 'login'
                  ? 'bg-white dark:bg-slate-700 text-emerald-600 shadow'
                  : 'text-slate-500'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => setModoAuth('register')}
              className={`py-2 rounded-lg font-semibold text-sm ${
                modoAuth === 'register'
                  ? 'bg-white dark:bg-slate-700 text-emerald-600 shadow'
                  : 'text-slate-500'
              }`}
            >
              Crear cuenta
            </button>
          </div>

          <form onSubmit={handleAuth} className="space-y-4">
            {modoAuth === 'register' && (
              <div>
                <label className="block text-sm font-medium mb-1">Nombre de tu negocio (opcional)</label>
                <div className="relative">
                  <Store size={18} className="absolute left-3 top-3 text-slate-400" />
                  <input
                    value={negocio}
                    onChange={(e) => setNegocio(e.target.value)}
                    placeholder="Ej. Sábanas y Más"
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium mb-1">Número de celular</label>
              <div className="relative">
                <Phone size={18} className="absolute left-3 top-3 text-slate-400" />
                <input
                  required
                  type="tel"
                  value={celular}
                  onChange={(e) => setCelular(e.target.value)}
                  placeholder="3164847433"
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">PIN (4 números)</label>
              <div className="relative">
                <Lock size={18} className="absolute left-3 top-3 text-slate-400" />
                <input
                  required
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="••••"
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                />
              </div>
            </div>

            {modoAuth === 'register' && (
              <div>
                <label className="block text-sm font-medium mb-1">
                  Palabra de seguridad (por si olvidas tu PIN)
                </label>
                <div className="relative">
                  <ShieldQuestion size={18} className="absolute left-3 top-3 text-slate-400" />
                  <input
                    required
                    value={respuesta}
                    onChange={(e) => setRespuesta(e.target.value)}
                    placeholder="Ej. Nombre de tu mamá o mascota"
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                </div>
              </div>
            )}

            {errorAuth && (
              <p className="text-sm text-red-600 bg-red-50 dark:bg-red-950/40 p-3 rounded-xl">
                {errorAuth}
              </p>
            )}

            <button
              disabled={enviandoAuth}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-base"
            >
              {enviandoAuth
                ? 'Procesando...'
                : modoAuth === 'login'
                ? 'Entrar a mi negocio'
                : 'Crear mi negocio'}
            </button>
          </form>
        </div>
      </div>
    )
  }

  // --- RESUMEN DEL DÍA ---
  const hoyStr = new Date().toLocaleDateString('es-CO')
  const ventasHoy = ventas.filter(
    (v) => new Date(v.fecha).toLocaleDateString('es-CO') === hoyStr
  )
  const gastosHoy = gastos.filter(
    (g) => new Date(g.fecha).toLocaleDateString('es-CO') === hoyStr
  )
  const totalHoy = ventasHoy.reduce((acc, v) => acc +
