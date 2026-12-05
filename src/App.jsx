import { useEffect, useState, useRef } from 'react'
import { supabase, celularAEmail, pinAPassword } from './lib/supabase'
import { cargarDatosNegocio, guardarDatosNegocio } from './lib/sync'
import ReciboCaja from './components/ReciboCaja'
import GestorFotos from './components/GestorFotos'
import Prestamos from './components/Prestamos'
import CatalogoPublico from './components/CatalogoPublico'
import {
  Sun, Moon, LogOut, Store, Phone, Lock, ShieldQuestion,
  ShoppingCart, Package, Users, BarChart3, Plus, Minus,
  Trash2, Search, Share2, Printer, Upload, X, Wifi, WifiOff,
  Edit3, Cloud, CloudOff, KeyRound, User, FolderPlus,
  TrendingDown, AlertTriangle, Send, Truck, Copy, Check
} from 'lucide-react'

const formatoPeso = (valor) =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0
  }).format(Number(valor) || 0)

const normalizarTexto = (txt) =>
  String(txt || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')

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
  const tiendaPublicaId = new URLSearchParams(window.location.search).get('tienda')
  if (tiendaPublicaId) {
    return <CatalogoPublico tiendaId={tiendaPublicaId} />
  }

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

  // Modal Cuenta (Perfil, Logo, PIN con verificación)
  const [modalCuenta, setModalCuenta] = useState(false)
  const [nombreNegocio, setNombreNegocio] = useState('')
  const [whatsappNegocio, setWhatsappNegocio] = useState('')
  const [pinActual, setPinActual] = useState('')
  const [nuevoPin, setNuevoPin] = useState('')
  const [mensajeCuenta, setMensajeCuenta] = useState('')

  // Modal Compartir Link de Catálogo
  const [modalCatalogo, setModalCatalogo] = useState(false)
  const [copiadoLink, setCopiadoLink] = useState(false)

  // Navegación (4 módulos)
  const [tab, setTab] = useState('vender')
  const [subTabClientes, setSubTabClientes] = useState('cartera')

  // Datos del negocio
  const [categorias, setCategorias] = useState(CATEGORIAS_INICIALES)
  const [productos, setProductos] = useState([])
  const [proveedores, setProveedores] = useState([])
  const [ventas, setVentas] = useState([])
  const [cartera, setCartera] = useState([])
  const [prestamos, setPrestamos] = useState([])
  const [gastos, setGastos] = useState([])
  const [logoNegocio, setLogoNegocio] = useState('')
  const [contadorRecibo, setContadorRecibo] = useState(1)

  // Estado Ventas (POS)
  const [busqueda, setBusqueda] = useState('')
  const [catFiltro, setCatFiltro] = useState('Todas')
  const [ordenVender, setOrdenVender] = useState('recientes')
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
  const [ordenInv, setOrdenInv] = useState('recientes')
  const [modalProducto, setModalProducto] = useState(false)
  const [modalCategorias, setModalCategorias] = useState(false)
  const [modalProveedores, setModalProveedores] = useState(false)
  const [nuevaCat, setNuevaCat] = useState('')
  const [errorCat, setErrorCat] = useState('')
  const [editId, setEditId] = useState(null)
  const [prodNombre, setProdNombre] = useState('')
  const [prodCat, setProdCat] = useState('General')
  const [prodPrecio, setProdPrecio] = useState('')
  const [prodCosto, setProdCosto] = useState('')
  const [prodStock, setProdStock] = useState('')
  const [prodProvId, setProdProvId] = useState('')
  const [prodFotos, setProdFotos] = useState([])

  // Proveedores form
  const [provNombre, setProvNombre] = useState('')
  const [provTel, setProvTel] = useState('')

  // Estado Abonos Cartera
  const [abonoId, setAbonoId] = useState(null)
  const [montoAbono, setMontoAbono] = useState('')

  // Estado Resumen (Diario/Mensual + Sencillo/Detallado)
  const [periodoResumen, setPeriodoResumen] = useState('diario')
  const [vistaResumen, setVistaResumen] = useState('sencillo')
  const [gastoConcepto, setGastoConcepto] = useState('')
  const [gastoMonto, setGastoMonto] = useState('')

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('aldia_dark', String(dark))
  }, [dark])

  const paqueteDatos = () => ({
    nombreNegocio,
    whatsappNegocio,
    categorias,
    productos,
    proveedores,
    ventas,
    cartera,
    prestamos,
    gastos,
    logoNegocio,
    contadorRecibo
  })

  useEffect(() => {
    const alConectar = () => {
      setOnline(true)
      if (user && datosCargadosRef.current) {
        guardarDatosNegocio(user.id, paqueteDatos()).then((r) => setSincronizado(r.sincronizado))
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
  }, [user, nombreNegocio, whatsappNegocio, categorias, productos, proveedores, ventas, cartera, prestamos, gastos, logoNegocio, contadorRecibo])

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
      const metaCel = user?.user_metadata?.celular || ''
      if (datos) {
        setNombreNegocio(datos.nombreNegocio ?? metaLimpio)
        setWhatsappNegocio(datos.whatsappNegocio ?? metaCel)
        if (datos.categorias?.length) setCategorias(datos.categorias)
        if (datos.productos) setProductos(datos.productos)
        if (datos.proveedores) setProveedores(datos.proveedores)
        if (datos.ventas) setVentas(datos.ventas)
        if (datos.cartera) setCartera(datos.cartera)
        if (datos.prestamos) setPrestamos(datos.prestamos)
        if (datos.gastos) setGastos(datos.gastos)
        if (datos.logoNegocio) setLogoNegocio(datos.logoNegocio)
        if (datos.contadorRecibo) setContadorRecibo(datos.contadorRecibo)
      } else {
        setNombreNegocio(metaLimpio)
        setWhatsappNegocio(metaCel)
      }
      datosCargadosRef.current = true
    })
  }, [user])

  // Guardar y sincronizar automáticamente (privado + catálogo público)
  useEffect(() => {
    if (!user || !datosCargadosRef.current) return
    const temporizador = setTimeout(() => {
      guardarDatosNegocio(user.id, paqueteDatos()).then((res) => setSincronizado(res.sincronizado))

      if (navigator.onLine) {
        supabase
          .from('catalogo_publico')
          .upsert(
            {
              user_id: user.id,
              nombre_negocio: nombreNegocio.trim() || 'AlDía',
              logo: logoNegocio || '',
              whatsapp: whatsappNegocio || user?.user_metadata?.celular || '',
              categorias,
              productos: productos.map((p) => ({
                id: p.id,
                nombre: p.nombre,
                categoria: p.categoria,
                precio: p.precio,
                stock: p.stock,
                foto: p.foto || '',
                fotos: p.fotos || []
              })),
              actualizado_en: new Date().toISOString()
            },
            { onConflict: 'user_id' }
          )
          .then(() => {})
      }
    }, 600)
    return () => clearTimeout(temporizador)
  }, [user, nombreNegocio, whatsappNegocio, categorias, productos, proveedores, ventas, cartera, prestamos, gastos, logoNegocio, contadorRecibo])

  const generarNumeroRecibo = (num) => `RC-${String(num).padStart(3, '0')}`
  const nombreMostrado = nombreNegocio.trim() || 'AlDía'
  const linkCatalogo = user ? `${window.location.origin}/?tienda=${user.id}` : ''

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

  // Cambio de PIN exigiendo el PIN actual
  const guardarCuenta = async (e) => {
    e.preventDefault()
    setMensajeCuenta('')
    if (nuevoPin.trim()) {
      if (!pinActual.trim()) {
        setMensajeCuenta('Debes escribir tu PIN actual para poder cambiarlo.')
        return
      }
      if (nuevoPin.trim().length < 4) {
        setMensajeCuenta('El nuevo PIN debe tener mínimo 4 números.')
        return
      }
      const { error: errCheck } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: pinAPassword(pinActual)
      })
      if (errCheck) {
        setMensajeCuenta('El PIN actual es incorrecto.')
        return
      }
      const { error } = await supabase.auth.updateUser({
        password: pinAPassword(nuevoPin)
      })
      if (error) {
        setMensajeCuenta('No se pudo actualizar el PIN. Intenta con internet.')
        return
      }
      setPinActual('')
      setNuevoPin('')
    }
    setMensajeCuenta('¡Datos de cuenta actualizados!')
  }

  const cerrarSesion = async () => {
    await supabase.auth.signOut()
  }

  // --- INVENTARIO Y CATEGORÍAS SIN DUPLICADOS ---
  const agregarCategoria = () => {
    setErrorCat('')
    const limpia = nuevaCat.trim()
    if (!limpia) return
    const norm = normalizarTexto(limpia)
    if (categorias.some((c) => normalizarTexto(c) === norm)) {
      setErrorCat('Esa categoría ya existe (aunque tenga puntos, comas o mayúsculas distintas).')
      return
    }
    setCategorias([...categorias, limpia])
    setNuevaCat('')
  }

  const eliminarCategoria = (cat) => {
    if (cat === 'General') return
    setCategorias(categorias.filter((c) => c !== cat))
  }

  const agregarProveedor = (e) => {
    e.preventDefault()
    if (!provNombre.trim()) return
    setProveedores([
      { id: Date.now().toString(), nombre: provNombre.trim(), telefono: provTel.trim() },
      ...proveedores
    ])
    setProvNombre('')
    setProvTel('')
  }

  const eliminarProveedor = (id) => {
    setProveedores(proveedores.filter((p) => p.id !== id))
  }

  const abrirNuevoProducto = () => {
    setEditId(null)
    setProdNombre('')
    setProdCat('General')
    setProdPrecio('')
    setProdCosto('')
    setProdStock('')
    setProdProvId('')
    setProdFotos([])
    setModalProducto(true)
  }

  const editarProducto = (p) => {
    setEditId(p.id)
    setProdNombre(p.nombre)
    setProdCat(p.categoria)
    setProdPrecio(String(p.precio))
    setProdCosto(String(p.costo || ''))
    setProdStock(String(p.stock))
    setProdProvId(p.proveedorId || '')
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
                costo: Number(prodCosto) || 0,
                stock: Number(prodStock) || 0,
                proveedorId: prodProvId,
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
          costo: Number(prodCosto) || 0,
          stock: Number(prodStock) || 0,
          proveedorId: prodProvId,
          foto: fotoPrincipal,
          fotos: prodFotos
        },
        ...productos
      ])
    }
    setModalProducto(false)
  }

  const eliminarProducto = (id) => {
    setProductos(productos.filter((p) => p.id !== id))
  }

  const pedirProveedorWhatsapp = (p) => {
    const prov = proveedores.find((pr) => pr.id === p.proveedorId)
    const texto = `Hola${prov ? ` ${prov.nombre}` : ''}, te escribe *${nombreMostrado}*. Necesito surtir *${p.nombre}* (${p.categoria}). Actualmente me quedan ${p.stock} unidades. ¿Tienes disponibilidad?`
    const tel = prov?.telefono ? prov.telefono.replace(/\D/g, '') : ''
    const url = tel
      ? `https://wa.me/57${tel}?text=${encodeURIComponent(texto)}`
      : `https://wa.me/?text=${encodeURIComponent(texto)}`
    window.open(url, '_blank')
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
        categoria: 'Venta libre',
        precio: precioNum,
        qty: 1,
        esLibre: true
      }
    ])
    setLibreNombre('')
    setLibrePrecio('')
    setModalLibre(false)
  }

  const copiarLinkCatalogo = () => {
    navigator.clipboard.writeText(linkCatalogo)
    setCopiadoLink(true)
    setTimeout(() => setCopiadoLink(false), 2000)
  }

  const enviarLinkCatalogoWhatsapp = () => {
    const texto = `✨ Mira el catálogo en línea de *${nombreMostrado}* y haz tu pedido fácil aquí:\n${linkCatalogo}`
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
      categoria: i.categoria || 'General',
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

  // --- CÁLCULOS RESUMEN (DIARIO Y MENSUAL) ---
  const ahora = new Date()
  const hoyStr = ahora.toLocaleDateString('es-CO')
  const mesActual = ahora.getMonth()
  const anioActual = ahora.getFullYear()

  const esEnPeriodo = (fechaIso) => {
    const f = new Date(fechaIso)
    if (periodoResumen === 'diario') return f.toLocaleDateString('es-CO') === hoyStr
    return f.getMonth() === mesActual && f.getFullYear() === anioActual
  }

  const ventasPeriodo = ventas.filter((v) => esEnPeriodo(v.fecha))
  const gastosPeriodo = gastos.filter((g) => esEnPeriodo(g.fecha))

  const totalVentasPeriodo = ventasPeriodo.reduce((acc, v) => acc + v.total, 0)
  const totalGastosPeriodo = gastosPeriodo.reduce((acc, g) => acc + g.monto, 0)
  const netoPeriodo = totalVentasPeriodo - totalGastosPeriodo
  const totalPorCobrar = cartera.reduce((acc, c) => acc + (c.total - c.abonado), 0)

  const porMetodo = ventasPeriodo.reduce(
    (acc, v) => {
      acc[v.metodo] = (acc[v.metodo] || 0) + v.total
      return acc
    },
    { efectivo: 0, transferencia: 0, fiado: 0 }
  )

  const porCategoria = ventasPeriodo.reduce((acc, v) => {
    ;(v.items || []).forEach((it) => {
      const cat = it.categoria || 'General'
      acc[cat] = (acc[cat] || 0) + it.precio * it.qty
    })
    return acc
  }, {})

  const aplicarOrden = (lista, tipo) => {
    return [...lista].sort((a, b) => {
      if (tipo === 'menor') return Number(a.precio) - Number(b.precio)
      if (tipo === 'mayor') return Number(b.precio) - Number(a.precio)
      return Number(b.id) - Number(a.id)
    })
  }

  const productosFiltrados = aplicarOrden(
    productos.filter((p) => {
      const matchCat = catFiltro === 'Todas' || p.categoria === catFiltro
      const matchText = p.nombre.toLowerCase().includes(busqueda.toLowerCase())
      return matchCat && matchText
    }),
    ordenVender
  )

  const inventarioFiltrado = aplicarOrden(
    productos.filter((p) => {
      const matchCat = catFiltroInv === 'Todas' || p.categoria === catFiltroInv
      const matchText = p.nombre.toLowerCase().includes(busquedaInv.toLowerCase())
      return matchCat && matchText
    }),
    ordenInv
  )

  return (
    <div className="min-h-screen pb-24 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* HEADER */}
      <header className="sticky top-0 z-20 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {logoNegocio && (
            <img src={logoNegocio} alt="Logo" className="w-10 h-10 rounded-xl object-cover" />
          )}
          <div>
            <h1 className="font-bold text-lg text-emerald-600 leading-tight">{nombreMostrado}</h1>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className={`inline-flex items-center gap-1 ${online ? 'text-emerald-600' : 'text-amber-500'}`}>
                {online ? <Wifi size={12} /> : <WifiOff size={12} />}
                {online ? 'En línea' : 'Sin internet'}
              </span>
              <span className={`inline-flex items-center gap-1 ${sincronizado ? 'text-emerald-600' : 'text-amber-500'}`}>
                {sincronizado ? <Cloud size={12} /> : <CloudOff size={12} />}
                {sincronizado ? 'Guardado en nube' : 'Pendiente subir'}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setMensajeCuenta('')
              setPinActual('')
              setNuevoPin('')
              setModalCuenta(true)
            }}
            className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            title="Mi cuenta (Nombre, Logo y PIN)"
          >
            <User size={18} />
          </button>
          <button
            onClick={() => setDark(!dark)}
            className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800"
            title="Cambiar tema"
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            onClick={cerrarSesion}
            className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600"
            title="Cerrar sesión"
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-4 space-y-4">
        {/* ================= PESTAÑA VENDER ================= */}
        {tab === 'vender' && (
          <>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search size={18} className="absolute left-3 top-3 text-slate-400" />
                <input
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar producto..."
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <select
                value={ordenVender}
                onChange={(e) => setOrdenVender(e.target.value)}
                className="px-2.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
                title="Ordenar productos"
              >
                <option value="recientes">Recientes</option>
                <option value="menor">$ Menor</option>
                <option value="mayor">$ Mayor</option>
              </select>
              <button
                onClick={() => setModalLibre(true)}
                className="px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs whitespace-nowrap inline-flex items-center gap-1"
              >
                <Plus size={15} /> Libre
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-2 overflow-x-auto pb-1 flex-1">
                {['Todas', ...categorias].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setCatFiltro(cat)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${
                      catFiltro === cat
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setModalCatalogo(true)}
                className="px-3 py-1.5 rounded-full bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 shrink-0"
              >
                <Share2 size={14} /> Tienda
              </button>
            </div>

            {productosFiltrados.length === 0 ? (
              <div className="text-center py-10 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
                <Package size={40} className="mx-auto text-slate-400 mb-2" />
                <p className="font-medium">No tienes productos todavía</p>
                <button
                  onClick={() => {
                    setTab('inventario')
                    abrirNuevoProducto()
                  }}
                  className="mt-3 px-4 py-2 rounded-xl bg-emerald-600 text-white font-semibold text-sm"
                >
                  Crear mi primer producto
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {productosFiltrados.map((p) => {
                  const fotoPortada = p.fotos?.[0] || p.foto
                  return (
                    <button
                      key={p.id}
                      onClick={() => agregarAlCarrito(p)}
                      className="text-left bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 transition flex flex-col justify-between"
                    >
                      {fotoPortada ? (
                        <img
                          src={fotoPortada}
                          alt={p.nombre}
                          className="w-full h-24 object-contain rounded-xl mb-2 bg-slate-50 dark:bg-slate-800"
                        />
                      ) : (
                        <div className="w-full h-20 rounded-xl bg-slate-100 dark:bg-slate-800 mb-2 flex items-center justify-center text-slate-400">
                          <Package size={28} />
                        </div>
                      )}
                      <div>
                        <span className="text-xs text-slate-500">{p.categoria}</span>
                        <h3 className="font-semibold text-sm leading-tight">{p.nombre}</h3>
                        <div className="flex justify-between items-center mt-1">
                          <span className="font-bold text-emerald-600">{formatoPeso(p.precio)}</span>
                          <span className={`text-xs ${p.stock <= 2 ? 'text-amber-600 font-semibold' : 'text-slate-500'}`}>
                            Disp: {p.stock}
                          </span>
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}

            {/* CARRITO */}
            {carrito.length > 0 && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border-2 border-emerald-500 space-y-3">
                <h2 className="font-bold text-base">Venta actual</h2>
                {carrito.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 text-sm">
                    <div className="flex-1">
                      <p className="font-medium">
                        {item.nombre} {item.esLibre && <span className="text-xs text-emerald-600">(Libre)</span>}
                      </p>
                      <p className="text-slate-500">{formatoPeso(item.precio)} c/u</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => cambiarQty(item.id, -1)}
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800"
                      >
                        <Minus size={16} />
                      </button>
                      <span className="font-bold w-6 text-center">{item.qty}</span>
                      <button
                        onClick={() => cambiarQty(item.id, 1)}
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800"
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                  </div>
                ))}

                <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <label className="text-sm font-medium">Descuento negociado ($)</label>
                    <input
                      type="number"
                      value={descuento}
                      onChange={(e) => setDescuento(e.target.value)}
                      placeholder="0"
                      className="w-32 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-right"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <input
                        list="lista-clientes-aldia"
                        value={clienteNombre}
                        onChange={(e) => {
                          const val = e.target.value
                          setClienteNombre(val)
                          const encontrado = clientesConocidos.find(
                            (c) => c.nombre.toLowerCase() === val.toLowerCase()
                          )
                          if (encontrado?.telefono) setClienteTel(encontrado.telefono)
                        }}
                        placeholder={metodoPago === 'fiado' ? 'Nombre cliente *' : 'Nombre cliente (opcional)'}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                      />
                      <datalist id="lista-clientes-aldia">
                        {clientesConocidos.map((c) => (
                          <option key={c.nombre} value={c.nombre} />
                        ))}
                      </datalist>
                    </div>
                    <input
                      value={clienteTel}
                      onChange={(e) => setClienteTel(e.target.value)}
                      placeholder="WhatsApp cliente"
                      className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                    />
                  </div>

                  {deudaClienteActual > 0 && (
                    <div className="text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 px-3 py-2 rounded-xl flex items-center gap-2 font-medium">
                      <AlertTriangle size={14} />
                      Este cliente tiene un saldo pendiente en cartera de {formatoPeso(deudaClienteActual)}.
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {['efectivo', 'transferencia', 'fiado'].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMetodoPago(m)}
                        className={`py-2 rounded-xl text-sm font-semibold capitalize ${
                          metodoPago === m
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800'
                        }`}
                      >
                        {m === 'fiado' ? 'Fiado / Abono' : m}
                      </button>
                    ))}
                  </div>

                  {metodoPago === 'fiado' && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="text-xs text-slate-500">¿Cuánto abona hoy? ($)</label>
                        <input
                          type="number"
                          value={abonoInicial}
                          onChange={(e) => setAbonoInicial(e.target.value)}
                          placeholder="0"
                          className="w-full px-3 py-2 rounded-xl border border-emerald-500 bg-transparent text-sm font-semibold"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-slate-500">Plazo en días</label>
                        <input
                          type="number"
                          value={diasPlazo}
                          onChange={(e) => setDiasPlazo(e.target.value)}
                          placeholder="15"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex justify-between items-center pt-2 text-lg font-bold">
                    <span>Total venta:</span>
                    <span className="text-emerald-600">{formatoPeso(totalVenta)}</span>
                  </div>

                  <button
                    onClick={registrarVenta}
                    className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-base"
                  >
                    Finalizar venta y generar Recibo
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {/* ================= PESTAÑA INVENTARIO ================= */}
        {tab === 'inventario' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-[160px]">
                <Search size={18} className="absolute left-3 top-3 text-slate-400" />
                <input
                  value={busquedaInv}
                  onChange={(e) => setBusquedaInv(e.target.value)}
                  placeholder="Buscar en inventario..."
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <select
                value={ordenInv}
                onChange={(e) => setOrdenInv(e.target.value)}
                className="px-2.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
              >
                <option value="recientes">Recientes</option>
                <option value="menor">$ Menor</option>
                <option value="mayor">$ Mayor</option>
              </select>
              <button
                onClick={() => {
                  setErrorCat('')
                  setModalCategorias(true)
                }}
                className="px-2.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                title="Categorías"
              >
                <FolderPlus size={15} /> Cat.
              </button>
              <button
                onClick={() => setModalProveedores(true)}
                className="px-2.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                title="Proveedores"
              >
                <Truck size={15} /> Prov.
              </button>
              <button
                onClick={abrirNuevoProducto}
                className="px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus size={15} /> Producto
              </button>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1">
              {['Todas', ...categorias].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCatFiltroInv(cat)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${
                    catFiltroInv === cat
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {inventarioFiltrado.length === 0 ? (
              <div className="text-center py-10 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
                <Package size={36} className="mx-auto text-slate-400 mb-2" />
                <p className="text-sm text-slate-500">No hay productos en esta vista.</p>
                <button
                  onClick={abrirNuevoProducto}
                  className="mt-3 px-4 py-2 rounded-xl bg-emerald-600 text-white font-semibold text-sm"
                >
                  + Agregar producto
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {inventarioFiltrado.map((p) => {
                  const fotoPortada = p.fotos?.[0] || p.foto
                  const stockBajo = p.stock <= 2
                  const prov = proveedores.find((pr) => pr.id === p.proveedorId)
                  return (
                    <div
                      key={p.id}
                      className={`bg-white dark:bg-slate-900 rounded-2xl p-3 border flex items-center justify-between gap-3 ${
                        stockBajo ? 'border-amber-400 dark:border-amber-600' : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        {fotoPortada ? (
                          <img
                            src={fotoPortada}
                            alt={p.nombre}
                            className="w-12 h-12 rounded-xl object-contain bg-slate-50"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                            <Package size={20} />
                          </div>
                        )}
                        <div>
                          <p className="font-semibold flex items-center gap-1.5 text-sm">
                            {p.nombre}
                            {stockBajo && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-bold">
                                Stock bajo
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500">
                            {p.categoria} • {formatoPeso(p.precio)} • Stock: {p.stock}
                            {p.costo > 0 ? ` • Costo: ${formatoPeso(p.costo)}` : ''}
                            {prov ? ` • Prov: ${prov.nombre}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-1">
                        {stockBajo && (
                          <button
                            onClick={() => pedirProveedorWhatsapp(p)}
                            className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600"
                            title="Pedir al proveedor por WhatsApp"
                          >
                            <Send size={16} />
                          </button>
                        )}
                        <button
                          onClick={() => editarProducto(p)}
                          className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800"
                        >
                          <Edit3 size={16} />
                        </button>
                        <button
                          onClick={() => eliminarProducto(p.id)}
                          className="p-2 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* ================= PESTAÑA CLIENTES (CARTERA + PRÉSTAMOS) ================= */}
        {tab === 'clientes' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 bg-white dark:bg-slate-900 p-1 rounded-2xl border border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setSubTabClientes('cartera')}
                className={`py-2 rounded-xl text-sm font-bold transition ${
                  subTabClientes === 'cartera'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-500'
                }`}
              >
                Cartera (Fiados)
              </button>
              <button
                onClick={() => setSubTabClientes('prestamos')}
                className={`py-2 rounded-xl text-sm font-bold transition ${
                  subTabClientes === 'prestamos'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-500'
                }`}
              >
                Préstamos
              </button>
            </div>

            {subTabClientes === 'cartera' ? (
              <>
                <div className="bg-emerald-600 text-white rounded-2xl p-4">
                  <p className="text-sm opacity-90">Total por cobrar en cartera</p>
                  <p className="text-3xl font-bold">{formatoPeso(totalPorCobrar)}</p>
                </div>

                {cartera.length === 0 ? (
                  <div className="text-center py-10 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-500">
                    No tienes clientes fiados pendientes.
                  </div>
                ) : (
                  cartera.map((c) => {
                    const saldo = c.total - c.abonado
                    const vencido = saldo > 0 && new Date(c.vencimiento) < new Date()
                    return (
                      <div
                        key={c.id}
                        className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-2"
                      >
                        <div className="flex justify-between items-start">
                          <div>
                            <h3 className="font-bold text-base">{c.cliente}</h3>
                            {c.concepto && <p className="text-xs text-slate-500">{c.concepto}</p>}
                            <p className="text-xs text-slate-500">
                              Vence: {new Date(c.vencimiento).toLocaleDateString('es-CO')}
                              {vencido && <span className="ml-2 text-red-600 font-bold">VENCIDO</span>}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className={`font-bold text-lg ${saldo === 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                              {saldo === 0 ? 'PAGADO' : formatoPeso(saldo)}
                            </p>
                            <p className="text-xs text-slate-500">Total: {formatoPeso(c.total)}</p>
                          </div>
                        </div>

                        {saldo > 0 && (
                          <div className="flex flex-wrap gap-2 pt-2">
                            {abonoId === c.id ? (
                              <div className="flex gap-2 w-full">
                                <input
                                  type="number"
                                  value={montoAbono}
                                  onChange={(e) => setMontoAbono(e.target.value)}
                                  placeholder="Valor del abono"
                                  className="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                                />
                                <button
                                  onClick={() => registrarAbono(c.id)}
                                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
                                >
                                  Abonar y Recibo
                                </button>
                                <button
                                  onClick={() => setAbonoId(null)}
                                  className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-sm"
                                >
                                  X
                                </button>
                              </div>
                            ) : (
                              <>
                                <button
                                  onClick={() => setAbonoId(c.id)}
                                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
                                >
                                  Registrar abono
                                </button>
                                <button
                                  onClick={() => cobrarWhatsapp(c)}
                                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold inline-flex items-center gap-1.5"
                                >
                                  <Share2 size={14} /> Cobrar por WhatsApp
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })
                )}
              </>
            ) : (
              <Prestamos
                prestamos={prestamos}
                onChange={setPrestamos}
                nombreNegocio={nombreMostrado}
              />
            )}
          </div>
        )}

        {/* ================= PESTAÑA RESUMEN (DIARIO/MENSUAL + SENCILLO/DETALLADO) ================= */}
        {tab === 'resumen' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 justify-between items-center">
              <div className="flex bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
                <button
                  onClick={() => setPeriodoResumen('diario')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                    periodoResumen === 'diario' ? 'bg-emerald-600 text-white' : 'text-slate-500'
                  }`}
                >
                  Hoy (Diario)
                </button>
                <button
                  onClick={() => setPeriodoResumen('mensual')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                    periodoResumen === 'mensual' ? 'bg-emerald-600 text-white' : 'text-slate-500'
                  }`}
                >
                  Este Mes
                </button>
              </div>

              <div className="flex bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
                <button
                  onClick={() => setVistaResumen('sencillo')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                    vistaResumen === 'sencillo' ? 'bg-slate-800 text-white dark:bg-slate-700' : 'text-slate-500'
                  }`}
                >
                  Sencillo
                </button>
                <button
                  onClick={() => setVistaResumen('detallado')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                    vistaResumen === 'detallado' ? 'bg-slate-800 text-white dark:bg-slate-700' : 'text-slate-500'
                  }`}
                >
                  Detallado
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-500">
                  Vendido ({periodoResumen === 'diario' ? 'hoy' : 'este mes'})
                </p>
                <p className="text-2xl font-bold text-emerald-600">{formatoPeso(totalVentasPeriodo)}</p>
                <p className="text-xs text-slate-500">{ventasPeriodo.length} ventas</p>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-500">
                  Gastos ({periodoResumen === 'diario' ? 'hoy' : 'este mes'})
                </p>
                <p className="text-2xl font-bold text-amber-600">{formatoPeso(totalGastosPeriodo)}</p>
                <p className="text-xs text-slate-500">{gastosPeriodo.length} gastos</p>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-500">Balance neto</p>
                <p className={`text-2xl font-bold ${netoPeriodo >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                  {formatoPeso(netoPeriodo)}
                </p>
              </div>
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-500">Total por cobrar</p>
                <p className="text-2xl font-bold text-red-600">{formatoPeso(totalPorCobrar)}</p>
              </div>
            </div>

            {vistaResumen === 'detallado' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-2">
                  <h3 className="font-bold text-sm">Por método de pago</h3>
                  <div className="space-y-1.5 text-sm">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Efectivo</span>
                      <span className="font-semibold">{formatoPeso(porMetodo.efectivo)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Transferencia</span>
                      <span className="font-semibold">{formatoPeso(porMetodo.transferencia)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Fiado / Crédito</span>
                      <span className="font-semibold">{formatoPeso(porMetodo.fiado)}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-2">
                  <h3 className="font-bold text-sm">Ventas por categoría</h3>
                  {Object.keys(porCategoria).length === 0 ? (
                    <p className="text-xs text-slate-500">Sin ventas en este periodo.</p>
                  ) : (
                    <div className="space-y-1.5 text-sm">
                      {Object.entries(porCategoria).map(([cat, val]) => (
                        <div key={cat} className="flex justify-between">
                          <span className="text-slate-500">{cat}</span>
                          <span className="font-semibold">{formatoPeso(val)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Registrar gasto */}
            <form
              onSubmit={registrarGasto}
              className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-2"
            >
              <h3 className="font-bold text-sm flex items-center gap-2">
                <TrendingDown size={16} className="text-amber-600" />
                Registrar gasto del negocio
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  required
                  value={gastoConcepto}
                  onChange={(e) => setGastoConcepto(e.target.value)}
                  placeholder="Concepto (ej. Bolsas, transporte)"
                  className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
                <input
                  required
                  type="number"
                  value={gastoMonto}
                  onChange={(e) => setGastoMonto(e.target.value)}
                  placeholder="Valor ($)"
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <button className="w-full py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-sm">
                Guardar gasto
              </button>

              {vistaResumen === 'detallado' && gastosPeriodo.length > 0 && (
                <div className="pt-2 space-y-1.5">
                  {gastosPeriodo.map((g) => (
                    <div
                      key={g.id}
                      className="flex justify-between items-center text-xs bg-slate-50 dark:bg-slate-800/60 px-3 py-2 rounded-xl"
                    >
                      <div>
                        <p className="font-semibold">{g.concepto}</p>
                        <p className="text-slate-500">{new Date(g.fecha).toLocaleDateString('es-CO')}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-amber-600">-{formatoPeso(g.monto)}</span>
                        <button type="button" onClick={() => eliminarGasto(g.id)} className="text-red-500 p-1">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </form>

            {/* Ventas del periodo */}
            <div className="space-y-2">
              <h3 className="font-bold text-sm">
                Ventas {periodoResumen === 'diario' ? 'de hoy' : 'del mes'} (reimprimir recibo)
              </h3>
              {ventasPeriodo.length === 0 ? (
                <p className="text-xs text-slate-500 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 text-center">
                  No hay ventas registradas en este periodo.
                </p>
              ) : (
                ventasPeriodo.map((v) => (
                  <div
                    key={v.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 flex justify-between items-center"
                  >
                    <div>
                      <p className="font-semibold text-sm">
                        {v.numero || 'RC'} • {v.cliente}
                      </p>
                      <p className="text-xs text-slate-500">
                        {new Date(v.fecha).toLocaleString('es-CO')} • {v.metodo.toUpperCase()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-emerald-600">{formatoPeso(v.total)}</span>
                      <button
                        onClick={() => setReciboActual(v)}
                        className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800"
                        title="Ver Recibo de Caja"
                      >
                        <Printer size={16} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </main>

      {/* MODAL COMPARTIR LINK DE TIENDA PÚBLICA */}
      {modalCatalogo && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl p-5 space-y-3 border border-slate-200 dark:border-slate-800">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base">Tu tienda en línea</h3>
              <button onClick={() => setModalCatalogo(false)} className="text-slate-400">
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Comparte este enlace con tus clientes. Podrán ver fotos, precios, armar su carrito y enviarte el pedido directo a tu WhatsApp.
            </p>
            <div className="flex gap-2">
              <input
                readOnly
                value={linkCatalogo}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <button
                onClick={copiarLinkCatalogo}
                className="px-3 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                {copiadoLink ? <Check size={14} /> : <Copy size={14} />}
                {copiadoLink ? 'Copiado' : 'Copiar'}
              </button>
            </div>
            <button
              onClick={enviarLinkCatalogoWhatsapp}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2"
            >
              <Share2 size={16} /> Enviar enlace por WhatsApp
            </button>
          </div>
        </div>
      )}

      {/* MODAL CUENTA (NOMBRE, WHATSAPP, LOGO Y PIN CON VERIFICACIÓN) */}
      {modalCuenta && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={guardarCuenta}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl p-5 space-y-3.5 border border-slate-200 dark:border-slate-800 my-auto"
          >
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base flex items-center gap-2">
                <User size={18} className="text-emerald-600" /> Mi cuenta y negocio
              </h3>
              <button type="button" onClick={() => setModalCuenta(false)} className="text-slate-400">
                <X size={18} />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Nombre de tu negocio (vacío = "AlDía")
              </label>
              <input
                value={nombreNegocio}
                onChange={(e) => setNombreNegocio(e.target.value)}
                placeholder="Ej. Sábanas y Más"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                WhatsApp para recibir pedidos del catálogo
              </label>
              <input
                type="tel"
                value={whatsappNegocio}
                onChange={(e) => setWhatsappNegocio(e.target.value)}
                placeholder="3164847433"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Logo del negocio</label>
              <div className="flex items-center gap-3">
                {logoNegocio && (
                  <img src={logoNegocio} alt="Logo" className="w-12 h-12 rounded-xl object-cover border" />
                )}
                <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-medium">
                  <Upload size={16} />
                  {logoNegocio ? 'Cambiar logo' : 'Subir logo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0]
                      if (file) setLogoNegocio(await comprimirLogo(file))
                    }}
                  />
                </label>
                {logoNegocio && (
                  <button
                    type="button"
                    onClick={() => setLogoNegocio('')}
                    className="text-xs text-red-500 font-medium"
                  >
                    Quitar
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
              <p className="text-xs font-semibold flex items-center gap-1">
                <KeyRound size={14} className="text-emerald-600" /> Cambiar PIN de acceso (opcional)
              </p>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pinActual}
                onChange={(e) => setPinActual(e.target.value)}
                placeholder="PIN actual *"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={nuevoPin}
                onChange={(e) => setNuevoPin(e.target.value)}
                placeholder="Nuevo PIN (mín. 4 números)"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>

            {mensajeCuenta && (
              <p className={`text-xs font-semibold ${mensajeCuenta.includes('¡') ? 'text-emerald-600' : 'text-red-600'}`}>
                {mensajeCuenta}
              </p>
            )}

            <button className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm">
              Guardar cambios
            </button>
          </form>
        </div>
      )}

      {/* MODAL PROVEEDORES */}
      {modalProveedores && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl p-5 space-y-3 border border-slate-200 dark:border-slate-800">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Truck size={18} className="text-emerald-600" /> Mis Proveedores
              </h3>
              <button onClick={() => setModalProveedores(false)} className="text-slate-400">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={agregarProveedor} className="space-y-2">
              <input
                required
                value={provNombre}
                onChange={(e) => setProvNombre(e.target.value)}
                placeholder="Nombre del proveedor"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
              <div className="flex gap-2">
                <input
                  type="tel"
                  value={provTel}
                  onChange={(e) => setProvTel(e.target.value)}
                  placeholder="WhatsApp del proveedor"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
                <button className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-semibold text-sm">
                  Agregar
                </button>
              </div>
            </form>
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {proveedores.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4">Sin proveedores registrados.</p>
              ) : (
                proveedores.map((pr) => (
                  <div
                    key={pr.id}
                    className="flex justify-between items-center bg-slate-50 dark:bg-slate-800 px-3 py-2 rounded-xl text-sm"
                  >
                    <div>
                      <p className="font-semibold">{pr.nombre}</p>
                      {pr.telefono && <p className="text-xs text-slate-500">{pr.telefono}</p>}
                    </div>
                    <button onClick={() => eliminarProveedor(pr.id)} className="text-red-500 p-1">
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL AGREGAR / EDITAR PRODUCTO */}
      {modalProducto && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={guardarProducto}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl p-5 space-y-3 border border-slate-200 dark:border-slate-800 my-auto"
          >
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base">{editId ? 'Editar producto' : 'Agregar producto'}</h3>
              <button type="button" onClick={() => setModalProducto(false)} className="text-slate-400">
                <X size={18} />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                value={prodNombre}
                onChange={(e) => setProdNombre(e.target.value)}
                placeholder="Nombre del producto"
                className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
              <select
                value={prodCat}
                onChange={(e) => setProdCat(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                {categorias.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                required
                type="number"
                value={prodPrecio}
                onChange={(e) => setProdPrecio(e.target.value)}
                placeholder="Precio de venta ($)"
                className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
              <input
                type="number"
                value={prodCosto}
                onChange={(e) => setProdCosto(e.target.value)}
                placeholder="Costo de compra ($)"
                className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
              <input
                type="number"
                value={prodStock}
                onChange={(e) => setProdStock(e.target.value)}
                placeholder="Cantidad disponible"
                className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
              <select
                value={prodProvId}
                onChange={(e) => setProdProvId(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="">Proveedor (opcional)</option>
                {proveedores.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.nombre}
                  </option>
                ))}
              </select>
            </div>

            <GestorFotos fotos={prodFotos} onChange={setProdFotos} />

            <button className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm">
              {editId ? 'Guardar cambios' : 'Guardar producto'}
            </button>
          </form>
        </div>
      )}

      {/* MODAL CATEGORÍAS */}
      {modalCategorias && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl p-5 space-y-3 border border-slate-200 dark:border-slate-800">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base">Categorías</h3>
              <button onClick={() => setModalCategorias(false)} className="text-slate-400">
                <X size={18} />
              </button>
            </div>
            <div className="flex gap-2">
              <input
                value={nuevaCat}
                onChange={(e) => {
                  setNuevaCat(e.target.value)
                  setErrorCat('')
                }}
                placeholder="Nueva categoría (ej. Cobijas)"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
              <button
                onClick={agregarCategoria}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-semibold text-sm"
              >
                Agregar
              </button>
            </div>
            {errorCat && <p className="text-xs text-red-600 font-medium">{errorCat}</p>}
            <div className="flex flex-wrap gap-2 pt-1">
              {categorias.map((c) => (
                <span
                  key={c}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-sm"
                >
                  {c}
                  {c !== 'General' && (
                    <button onClick={() => eliminarCategoria(c)} className="text-red-500">
                      <X size={14} />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL VENTA LIBRE */}
      {modalLibre && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={agregarVentaLibre}
            className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl p-5 space-y-3 border border-slate-200 dark:border-slate-800"
          >
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base">Agregar venta libre</h3>
              <button type="button" onClick={() => setModalLibre(false)} className="text-slate-400">
                <X size={18} />
              </button>
            </div>
            <input
              required
              value={libreNombre}
              onChange={(e) => setLibreNombre(e.target.value)}
              placeholder="Producto o concepto"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
            <input
              required
              type="number"
              value={librePrecio}
              onChange={(e) => setLibrePrecio(e.target.value)}
              placeholder="Valor ($)"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
            <button className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm">
              Agregar al carrito
            </button>
          </form>
        </div>
      )}

      {/* MODAL RECIBO DE CAJA */}
      <ReciboCaja
        recibo={reciboActual}
        nombreNegocio={nombreMostrado}
        logoNegocio={logoNegocio}
        onCerrar={() => setReciboActual(null)}
      />

      {/* BARRA DE NAVEGACIÓN INFERIOR (4 MÓDULOS) */}
      <nav className="fixed bottom-0 inset-x-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 py-2 z-30">
        {[
          { id: 'vender', label: 'Vender', icon: ShoppingCart },
          { id: 'inventario', label: 'Inventario', icon: Package },
          { id: 'clientes', label: 'Clientes', icon: Users },
          { id: 'resumen', label: 'Resumen', icon: BarChart3 }
        ].map((item) => {
          const Icon = item.icon
          const active = tab === item.id
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`outline-none focus:outline-none flex flex-col items-center gap-1 text-[11px] font-semibold ${
                active ? 'text-emerald-600' : 'text-slate-500'
              }`}
            >
              <Icon size={19} />
              {item.label}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
