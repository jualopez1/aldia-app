import { useEffect, useState, useRef } from 'react'
import { supabase, celularAEmail, pinAPassword } from './lib/supabase'
import { cargarDatosNegocio, guardarDatosNegocio } from './lib/sync'
import {
  descargarFlyerProducto,
  descargarFlyerTienda,
  descargarReporteResumen
} from './lib/flyers'
import ReciboCaja from './components/ReciboCaja'
import GestorFotos from './components/GestorFotos'
import Prestamos from './components/Prestamos'
import CatalogoPublico from './components/CatalogoPublico'
import {
  Sun, Moon, LogOut, Store, Phone, Lock, ShieldQuestion,
  ShoppingCart, Package, Users, BarChart3, Plus, Minus,
  Trash2, Search, Share2, Printer, Upload, X, Edit3,
  KeyRound, User, UserPlus, TrendingDown, AlertTriangle, Send,
  Truck, Copy, Check, Image as ImageIcon, Download,
  ChevronLeft, ChevronRight, Eye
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

const formatearWhatsappColombia = (tel) => {
  const limpio = String(tel || '').replace(/\D/g, '')
  if (!limpio) return ''
  if (limpio.startsWith('57') && limpio.length >= 12) return limpio
  return `57${limpio}`
}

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
        resolve(canvas.toDataURL('image/png', 0.85))
      }
      img.src = e.target.result
    }
    reader.readAsDataURL(file)
  })

// Extrae el color dominante del logo ignorando blancos, negros y transparencias
const extraerColorLogo = (dataUrl) =>
  new Promise((resolve) => {
    if (!dataUrl) return resolve('#059669')
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      const canvas = document.createElement('canvas')
      const size = 48
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0, size, size)
      const data = ctx.getImageData(0, 0, size, size).data
      const conteo = {}
      let mejorColor = '#059669'
      let maxVotos = 0

      for (let i = 0; i < data.length; i += 4) {
        const r = data[i]
        const g = data[i + 1]
        const b = data[i + 2]
        const a = data[i + 3]
        if (a < 180) continue
        const brillo = (r * 299 + g * 587 + b * 114) / 1000
        if (brillo > 225 || brillo < 28) continue
        const saturacion = Math.max(r, g, b) - Math.min(r, g, b)
        if (saturacion < 25) continue

        const qr = Math.round(r / 24) * 24
        const qg = Math.round(g / 24) * 24
        const qb = Math.round(b / 24) * 24
        const clave = `${qr},${qg},${qb}`
        conteo[clave] = (conteo[clave] || 0) + 1
        if (conteo[clave] > maxVotos) {
          maxVotos = conteo[clave]
          const hex = (n) => Math.min(255, n).toString(16).padStart(2, '0')
          mejorColor = `#${hex(qr)}${hex(qg)}${hex(qb)}`
        }
      }
      resolve(mejorColor)
    }
    img.onerror = () => resolve('#059669')
    img.src = dataUrl
  })

const CATEGORIAS_INICIALES = ['General', 'Sábanas 1,40', 'Sábanas 1,60', 'Sábanas 2 m', 'Toallas']

export default function App() {
  const tiendaPublicaId = new URLSearchParams(window.location.search).get('tienda')
  if (tiendaPublicaId) {
    return <CatalogoPublico tiendaId={tiendaPublicaId} />
  }
  return <AlDiaApp />
}

function AlDiaApp() {
  const [dark, setDark] = useState(() => localStorage.getItem('aldia_dark') === 'true')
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

  // Modal Cuenta
  const [modalCuenta, setModalCuenta] = useState(false)
  const [nombreNegocio, setNombreNegocio] = useState('')
  const [whatsappNegocio, setWhatsappNegocio] = useState('')
  const [colorMarca, setColorMarca] = useState('#059669')
  const [pinActual, setPinActual] = useState('')
  const [nuevoPin, setNuevoPin] = useState('')
  const [mensajeCuenta, setMensajeCuenta] = useState('')

  // Modal Catálogo y Flyer Tienda
  const [modalCatalogo, setModalCatalogo] = useState(false)
  const [copiadoLink, setCopiadoLink] = useState(false)

  // Visor de fotos completo
  const [visorFoto, setVisorFoto] = useState(null)

  // Aviso producto agotado
  const [prodAgotadoAviso, setProdAgotadoAviso] = useState(null)

  // Navegación (4 módulos)
  const [tab, setTab] = useState('vender')
  const [subTabClientes, setSubTabClientes] = useState('cartera')
  const [subTabResumen, setSubTabResumen] = useState('balance')

  // Datos del negocio
  const [categorias, setCategorias] = useState(CATEGORIAS_INICIALES)
  const [productos, setProductos] = useState([])
  const [proveedores, setProveedores] = useState([])
  const [clientes, setClientes] = useState([])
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
  const [mostrarSugerenciasCli, setMostrarSugerenciasCli] = useState(false)
  const [diasPlazo, setDiasPlazo] = useState('15')
  const [reciboActual, setReciboActual] = useState(null)

  // Modal Venta Rápida
  const [modalRapida, setModalRapida] = useState(false)
  const [rapidaNombre, setRapidaNombre] = useState('')
  const [rapidaPrecio, setRapidaPrecio] = useState('')

  // Modal Crear Cliente
  const [modalNuevoCliente, setModalNuevoCliente] = useState(false)
  const [nuevoCliNombre, setNuevoCliNombre] = useState('')
  const [nuevoCliTel, setNuevoCliTel] = useState('')

  // Estado Inventario
  const [busquedaInv, setBusquedaInv] = useState('')
  const [catFiltroInv, setCatFiltroInv] = useState('Todas')
  const [ordenInv, setOrdenInv] = useState('recientes')
  const [modalProducto, setModalProducto] = useState(false)
  const [modalProveedores, setModalProveedores] = useState(false)
  const [mostrarNuevaCat, setMostrarNuevaCat] = useState(false)
  const [nuevaCat, setNuevaCat] = useState('')
  const [errorCat, setErrorCat] = useState('')
  const [editId, setEditId] = useState(null)
  const [prodNombre, setProdNombre] = useState('')
  const [prodDesc, setProdDesc] = useState('')
  const [prodCat, setProdCat] = useState('General')
  const [prodPrecio, setProdPrecio] = useState('')
  const [prodCosto, setProdCosto] = useState('')
  const [prodStock, setProdStock] = useState('')
  const [prodProvId, setProdProvId] = useState('')
  const [prodFotos, setProdFotos] = useState([])

  // Proveedores
  const [provNombre, setProvNombre] = useState('')
  const [provTel, setProvTel] = useState('')

  // Cartera: abonos y ficha cliente
  const [abonoId, setAbonoId] = useState(null)
  const [montoAbono, setMontoAbono] = useState('')
  const [clienteDetalle, setClienteDetalle] = useState(null)
  const [editClienteMode, setEditClienteMode] = useState(false)
  const [editCliNombre, setEditCliNombre] = useState('')
  const [editCliTel, setEditCliTel] = useState('')
  const [editCliVenc, setEditCliVenc] = useState('')

  // Resumen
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
    colorMarca,
    categorias,
    productos,
    proveedores,
    clientes,
    ventas,
    cartera,
    prestamos,
    gastos,
    logoNegocio,
    contadorRecibo
  })

  useEffect(() => {
    const alConectar = () => {
      if (user && datosCargadosRef.current) {
        guardarDatosNegocio(user.id, paqueteDatos())
      }
    }
    window.addEventListener('online', alConectar)
    return () => window.removeEventListener('online', alConectar)
  }, [user, nombreNegocio, whatsappNegocio, colorMarca, categorias, productos, proveedores, clientes, ventas, cartera, prestamos, gastos, logoNegocio, contadorRecibo])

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

  // Cargar datos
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
        if (datos.colorMarca) setColorMarca(datos.colorMarca)
        if (datos.categorias?.length) setCategorias(datos.categorias)
        if (datos.productos) setProductos(datos.productos)
        if (datos.proveedores) setProveedores(datos.proveedores)
        if (datos.clientes) setClientes(datos.clientes)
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

  // Guardar y sincronizar silenciosamente (privado + catálogo público)
  useEffect(() => {
    if (!user || !datosCargadosRef.current) return
    const temporizador = setTimeout(() => {
      guardarDatosNegocio(user.id, paqueteDatos())
      if (navigator.onLine) {
        const telDueno = whatsappNegocio.trim() || user?.user_metadata?.celular || ''
        supabase
          .from('catalogo_publico')
          .upsert(
            {
              user_id: user.id,
              nombre_negocio: nombreNegocio.trim() || 'AlDía',
              logo: logoNegocio || '',
              whatsapp: telDueno,
              color_marca: colorMarca || '#059669',
              categorias,
              productos: productos.map((p) => ({
                id: p.id,
                nombre: p.nombre,
                descripcion: p.descripcion || '',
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
  }, [user, nombreNegocio, whatsappNegocio, colorMarca, categorias, productos, proveedores, clientes, ventas, cartera, prestamos, gastos, logoNegocio, contadorRecibo])

  const generarNumeroRecibo = (num) => `RC-${String(num).padStart(3, '0')}`
  const nombreMostrado = nombreNegocio.trim() || 'AlDía'
  const whatsappActivo = whatsappNegocio.trim() || user?.user_metadata?.celular || ''
  const linkCatalogo = user ? `${window.location.origin}/?tienda=${user.id}` : ''

  const abrirVisorFotos = (p) => {
    const lista = p.fotos?.length ? p.fotos : p.foto ? [p.foto] : []
    if (!lista.length) return
    setVisorFoto({ producto: p, fotos: lista, idx: 0 })
  }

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

  // --- CATEGORÍAS ---
  const agregarCategoria = () => {
    setErrorCat('')
    const limpia = nuevaCat.trim()
    if (!limpia) return
    const norm = normalizarTexto(limpia)
    if (categorias.some((c) => normalizarTexto(c) === norm)) {
      setErrorCat('Esa categoría ya existe.')
      return
    }
    setCategorias([...categorias, limpia])
    setProdCat(limpia)
    setNuevaCat('')
    setMostrarNuevaCat(false)
  }

  const eliminarCategoria = (cat) => {
    if (cat === 'General') return
    setCategorias(categorias.filter((c) => c !== cat))
    if (prodCat === cat) setProdCat('General')
  }

  // --- PROVEEDORES ---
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

  // --- CREAR CLIENTE ---
  const crearCliente = (e) => {
    e.preventDefault()
    if (!nuevoCliNombre.trim()) return
    const nuevo = {
      id: Date.now().toString(),
      nombre: nuevoCliNombre.trim(),
      telefono: nuevoCliTel.trim()
    }
    setClientes([nuevo, ...clientes])
    setNuevoCliNombre('')
    setNuevoCliTel('')
    setModalNuevoCliente(false)
  }

  // --- INVENTARIO ---
  const abrirNuevoProducto = () => {
    setEditId(null)
    setProdNombre('')
    setProdDesc('')
    setProdCat('General')
    setProdPrecio('')
    setProdCosto('')
    setProdStock('')
    setProdProvId('')
    setProdFotos([])
    setMostrarNuevaCat(false)
    setErrorCat('')
    setModalProducto(true)
  }

  const editarProducto = (p) => {
    setEditId(p.id)
    setProdNombre(p.nombre)
    setProdDesc(p.descripcion || '')
    setProdCat(p.categoria)
    setProdPrecio(String(p.precio))
    setProdCosto(String(p.costo || ''))
    setProdStock(String(p.stock))
    setProdProvId(p.proveedorId || '')
    setProdFotos(p.fotos?.length ? p.fotos : p.foto ? [p.foto] : [])
    setMostrarNuevaCat(false)
    setErrorCat('')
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
                descripcion: prodDesc.trim(),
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
          descripcion: prodDesc.trim(),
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
    if (!confirm('¿Eliminar este producto del inventario?')) return
    setProductos(productos.filter((p) => p.id !== id))
  }

  // Conecta inmediatamente al WhatsApp del proveedor registrado
  const pedirProveedorWhatsapp = (p) => {
    const prov = proveedores.find((pr) => pr.id === p.proveedorId)
    const texto = `Hola${prov ? ` ${prov.nombre}` : ''}, te escribe *${nombreMostrado}*. Necesito surtir *${p.nombre}* (${p.categoria}). Actualmente me quedan ${p.stock} unidades. ¿Tienes disponibilidad?`
    const tel = formatearWhatsappColombia(prov?.telefono)
    const url = tel
      ? `https://wa.me/${tel}?text=${encodeURIComponent(texto)}`
      : `https://wa.me/?text=${encodeURIComponent(texto)}`
    window.open(url, '_blank')
  }

  // --- VENTAS ---
  const agregarAlCarrito = (prod) => {
    const stockReal = Number(prod.stock) || 0
    if (stockReal <= 0) {
      setProdAgotadoAviso(prod)
      return
    }
    const existe = carrito.find((c) => c.id === prod.id)
    if (existe) {
      if (existe.qty >= stockReal) return
      setCarrito(
        carrito.map((c) =>
          c.id === prod.id ? { ...c, qty: Math.min(stockReal, c.qty + 1) } : c
        )
      )
    } else {
      setCarrito([...carrito, { ...prod, qty: 1 }])
    }
  }

  const agregarVentaRapida = (e) => {
    e.preventDefault()
    const precioNum = Number(rapidaPrecio)
    if (!rapidaNombre.trim() || !precioNum || precioNum <= 0) return
    setCarrito([
      ...carrito,
      {
        id: `libre-${Date.now()}`,
        nombre: rapidaNombre.trim(),
        categoria: 'Venta rápida',
        precio: precioNum,
        qty: 1,
        esLibre: true
      }
    ])
    setRapidaNombre('')
    setRapidaPrecio('')
    setModalRapida(false)
  }

  const cambiarQty = (id, delta) => {
    setCarrito(
      carrito
        .map((c) => {
          if (c.id !== id) return c
          if (c.esLibre) return { ...c, qty: c.qty + delta }
          const prodActual = productos.find((p) => p.id === c.id)
          const stockMax = Number(prodActual?.stock ?? c.stock) || 1
          return { ...c, qty: Math.min(stockMax, c.qty + delta) }
        })
        .filter((c) => c.qty > 0)
    )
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

  const subtotal = carrito.reduce((acc, item) => acc + item.precio * item.qty, 0)
  const descNum = Math.min(subtotal, Math.max(0, Number(descuento) || 0))
  const totalVenta = subtotal - descNum

  // Directorio unificado de clientes (creados + cartera + ventas)
  const clientesConocidos = Array.from(
    new Map(
      [
        ...clientes.map((c) => ({ nombre: c.nombre, telefono: c.telefono || '' })),
        ...cartera.map((c) => ({ nombre: c.cliente, telefono: c.telefono || '' })),
        ...ventas.map((v) => ({ nombre: v.cliente, telefono: v.telefono || '' }))
      ]
        .filter((x) => x.nombre && x.nombre !== 'Cliente general')
        .map((x) => [x.nombre.toLowerCase(), x])
    ).values()
  )

  const sugerenciasClientes = clienteNombre.trim()
    ? clientesConocidos.filter((c) =>
        normalizarTexto(c.nombre).includes(normalizarTexto(clienteNombre))
      )
    : []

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

    const actualizada = cartera.map((c) =>
      c.id === id
        ? {
            ...c,
            abonado: nuevoAbonado,
            abonos: [...(c.abonos || []), { fecha: new Date().toISOString(), monto: val }]
          }
        : c
    )
    setCartera(actualizada)
    setContadorRecibo(contadorRecibo + 1)

    if (clienteDetalle?.id === id) {
      setClienteDetalle(actualizada.find((c) => c.id === id))
    }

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

  const abrirFichaCliente = (c) => {
    setClienteDetalle(c)
    setEditClienteMode(false)
    setEditCliNombre(c.cliente)
    setEditCliTel(c.telefono || '')
    setEditCliVenc(c.vencimiento ? new Date(c.vencimiento).toISOString().slice(0, 10) : '')
  }

  const guardarEdicionCliente = (e) => {
    e.preventDefault()
    if (!clienteDetalle || !editCliNombre.trim()) return
    const nuevaFechaIso = editCliVenc ? new Date(`${editCliVenc}T12:00:00`).toISOString() : clienteDetalle.vencimiento
    const actualizada = cartera.map((c) =>
      c.id === clienteDetalle.id
        ? { ...c, cliente: editCliNombre.trim(), telefono: editCliTel.trim(), vencimiento: nuevaFechaIso }
        : c
    )
    setCartera(actualizada)
    setClienteDetalle(actualizada.find((c) => c.id === clienteDetalle.id))
    setEditClienteMode(false)
  }

  const eliminarCuentaCartera = (id) => {
    if (!confirm('¿Eliminar este registro de cartera?')) return
    setCartera(cartera.filter((c) => c.id !== id))
    setClienteDetalle(null)
  }

  const cobrarWhatsapp = (c) => {
    const saldo = c.total - c.abonado
    const texto = `Hola ${c.cliente}, te saluda *${nombreMostrado}*. Te recordamos tu saldo pendiente de *${formatoPeso(
      saldo
    )}* con fecha límite ${new Date(c.vencimiento).toLocaleDateString('es-CO')}. ¡Muchas gracias!`
    const tel = formatearWhatsappColombia(c.telefono)
    const url = tel
      ? `https://wa.me/${tel}?text=${encodeURIComponent(texto)}`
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

  // --- LOGIN / REGISTRO ---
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

  // --- CÁLCULOS RESUMEN ---
  const ahora = new Date()
  const hoyInicio = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()).getTime()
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

  const carteraOrdenada = [...cartera].sort((a, b) => {
    const saldoA = a.total - a.abonado
    const saldoB = b.total - b.abonado
    if (saldoA === 0 && saldoB > 0) return 1
    if (saldoB === 0 && saldoA > 0) return -1
    return new Date(a.vencimiento).getTime() - new Date(b.vencimiento).getTime()
  })

  const estadoVencimiento = (c) => {
    const saldo = c.total - c.abonado
    if (saldo <= 0) return { label: 'PAGADO', tipo: 'pagado' }
    const venc = new Date(c.vencimiento)
    const vencInicio = new Date(venc.getFullYear(), venc.getMonth(), venc.getDate()).getTime()
    const diffDias = Math.round((vencInicio - hoyInicio) / 86400000)
    if (diffDias < 0) return { label: `VENCIDO (${Math.abs(diffDias)}d)`, tipo: 'vencido' }
    if (diffDias === 0) return { label: 'VENCE HOY', tipo: 'pronto' }
    if (diffDias <= 3) return { label: `VENCE EN ${diffDias}d`, tipo: 'pronto' }
    return { label: 'AL DÍA', tipo: 'ok' }
  }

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
    <div className="min-h-screen pb-28 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* HEADER LIMPIO CON COLOR DEL LOGO */}
      <header className="sticky top-0 z-20 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          {logoNegocio && (
            <img src={logoNegocio} alt="Logo" className="w-9 h-9 rounded-xl object-cover" />
          )}
          <h1 className="font-bold text-xl leading-tight" style={{ color: colorMarca }}>
            {nombreMostrado}
          </h1>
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
            title="Mi cuenta"
          >
            <User size={18} />
          </button>
          <button
            onClick={() => setDark(!dark)}
            className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800"
            title="Tema"
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            onClick={cerrarSesion}
            className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600"
            title="Salir"
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-4 space-y-3.5">
        {/* ================= PESTAÑA VENDER ================= */}
        {tab === 'vender' && (
          <>
            <div className="relative">
              <Search size={18} className="absolute left-3 top-3 text-slate-400" />
              <input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar producto..."
                className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={catFiltro}
                onChange={(e) => setCatFiltro(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
              >
                <option value="Todas">Categoría: Todas</option>
                {categorias.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                value={ordenVender}
                onChange={(e) => setOrdenVender(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
              >
                <option value="recientes">Ordenar: Recientes</option>
                <option value="menor">Menor precio</option>
                <option value="mayor">Mayor precio</option>
              </select>
            </div>

            <button
              onClick={() => setModalCatalogo(true)}
              style={{ backgroundColor: colorMarca }}
              className="w-full py-2.5 rounded-xl text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm"
            >
              <Share2 size={16} /> Catálogo
            </button>

            {productosFiltrados.length === 0 ? (
              <div className="text-center py-10 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
                <Package size={40} className="mx-auto text-slate-400 mb-2" />
                <p className="font-medium text-sm">No hay productos para mostrar</p>
                <button
                  onClick={() => {
                    setTab('inventario')
                    abrirNuevoProducto()
                  }}
                  style={{ backgroundColor: colorMarca }}
                  className="mt-3 px-4 py-2 rounded-xl text-white font-semibold text-sm"
                >
                  + Crear producto
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {productosFiltrados.map((p) => {
                  const fotoPortada = p.fotos?.[0] || p.foto
                  const agotado = (Number(p.stock) || 0) <= 0
                  return (
                    <div
                      key={p.id}
                      className={`bg-white dark:bg-slate-900 rounded-2xl p-2.5 border flex flex-col justify-between transition ${
                        agotado
                          ? 'border-slate-200 dark:border-slate-800 opacity-70'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="relative">
                        <div
                          onClick={() => (fotoPortada ? abrirVisorFotos(p) : agregarAlCarrito(p))}
                          className="cursor-pointer"
                        >
                          {fotoPortada ? (
                            <img
                              src={fotoPortada}
                              alt={p.nombre}
                              className="w-full h-28 object-contain rounded-xl mb-2 bg-slate-50 dark:bg-slate-800"
                            />
                          ) : (
                            <div className="w-full h-24 rounded-xl bg-slate-100 dark:bg-slate-800 mb-2 flex items-center justify-center text-slate-400">
                              <Package size={28} />
                            </div>
                          )}
                        </div>

                        {agotado && (
                          <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-lg bg-slate-800/85 text-white text-[10px] font-bold">
                            Agotado
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            descargarFlyerProducto({
                              producto: p,
                              nombreNegocio: nombreMostrado,
                              logoNegocio,
                              whatsapp: whatsappActivo
                            })
                          }}
                          className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-white/90 dark:bg-slate-800/90 shadow-sm"
                          style={{ color: colorMarca }}
                          title="Descargar flyer para estado de WhatsApp"
                        >
                          <ImageIcon size={14} />
                        </button>
                      </div>

                      <div onClick={() => agregarAlCarrito(p)} className="cursor-pointer">
                        <span className="text-[11px] text-slate-500">{p.categoria}</span>
                        <h3 className="font-semibold text-sm leading-tight">{p.nombre}</h3>
                        <div className="flex justify-between items-center mt-1">
                          <span className="font-bold" style={{ color: colorMarca }}>
                            {formatoPeso(p.precio)}
                          </span>
                          <span
                            className={`text-[11px] ${
                              agotado
                                ? 'text-red-500 font-bold'
                                : p.stock <= 2
                                ? 'text-amber-600 font-semibold'
                                : 'text-slate-500'
                            }`}
                          >
                            {agotado ? 'Sin stock' : `Disp: ${p.stock}`}
                          </span>
                        </div>
                        <button
                          type="button"
                          style={!agotado ? { backgroundColor: colorMarca } : undefined}
                          className={`mt-2 w-full py-1.5 rounded-xl text-xs font-bold ${
                            agotado
                              ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                              : 'text-white'
                          }`}
                        >
                          {agotado ? 'Sin existencias' : 'Agregar'}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {/* CARRITO */}
            {carrito.length > 0 && (
              <div
                className="bg-white dark:bg-slate-900 rounded-2xl p-4 border-2 space-y-3"
                style={{ borderColor: colorMarca }}
              >
                <h2 className="font-bold text-base">Venta actual</h2>
                {carrito.map((item) => {
                  const prodReal = productos.find((p) => p.id === item.id)
                  const maxStock = item.esLibre ? 9999 : Number(prodReal?.stock ?? item.stock) || 1
                  const alLimite = !item.esLibre && item.qty >= maxStock
                  return (
                    <div key={item.id} className="flex items-center justify-between gap-2 text-sm">
                      <div className="flex-1">
                        <p className="font-medium">
                          {item.nombre}{' '}
                          {item.esLibre && (
                            <span className="text-xs text-emerald-600">(Venta rápida)</span>
                          )}
                        </p>
                        <p className="text-slate-500 text-xs">{formatoPeso(item.precio)} c/u</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => cambiarQty(item.id, -1)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800"
                        >
                          <Minus size={15} />
                        </button>
                        <span className="font-bold w-6 text-center">{item.qty}</span>
                        <button
                          disabled={alLimite}
                          onClick={() => cambiarQty(item.id, 1)}
                          className={`p-1.5 rounded-lg ${
                            alLimite
                              ? 'bg-slate-100 text-slate-300 dark:bg-slate-800 dark:text-slate-600 cursor-not-allowed'
                              : 'bg-slate-100 dark:bg-slate-800'
                          }`}
                        >
                          <Plus size={15} />
                        </button>
                      </div>
                    </div>
                  )
                })}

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

                  {/* BUSCADOR INTELIGENTE DE CLIENTES */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="relative">
                      <input
                        value={clienteNombre}
                        onFocus={() => setMostrarSugerenciasCli(true)}
                        onBlur={() => setTimeout(() => setMostrarSugerenciasCli(false), 180)}
                        onChange={(e) => {
                          setClienteNombre(e.target.value)
                          setMostrarSugerenciasCli(true)
                        }}
                        placeholder={metodoPago === 'fiado' ? 'Buscar cliente *' : 'Buscar cliente'}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                      />
                      {mostrarSugerenciasCli && sugerenciasClientes.length > 0 && (
                        <div className="absolute left-0 right-0 top-full mt-1 z-40 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg max-h-40 overflow-y-auto">
                          {sugerenciasClientes.map((c) => (
                            <button
                              key={c.nombre}
                              type="button"
                              onMouseDown={() => {
                                setClienteNombre(c.nombre)
                                if (c.telefono) setClienteTel(c.telefono)
                                setMostrarSugerenciasCli(false)
                              }}
                              className="w-full text-left px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-700 flex justify-between items-center border-b last:border-b-0 border-slate-100 dark:border-slate-700"
                            >
                              <span className="font-semibold">{c.nombre}</span>
                              {c.telefono && <span className="text-slate-400">{c.telefono}</span>}
                            </button>
                          ))}
                        </div>
                      )}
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
                        style={metodoPago === m ? { backgroundColor: colorMarca } : undefined}
                        className={`py-2 rounded-xl text-sm font-semibold capitalize ${
                          metodoPago === m
                            ? 'text-white'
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
                    <span style={{ color: colorMarca }}>{formatoPeso(totalVenta)}</span>
                  </div>

                  <button
                    onClick={registrarVenta}
                    style={{ backgroundColor: colorMarca }}
                    className="w-full py-3 rounded-xl text-white font-bold text-base"
                  >
                    Finalizar venta y generar Recibo
                  </button>
                </div>
              </div>
            )}

            {/* BOTÓN FLOTANTE + VENTA RÁPIDA */}
            <button
              onClick={() => setModalRapida(true)}
              style={{ backgroundColor: colorMarca }}
              className="fixed bottom-20 right-4 z-30 px-4 py-3 rounded-full text-white font-bold text-sm shadow-lg inline-flex items-center gap-1.5"
            >
              <Plus size={18} /> Venta rápida
            </button>
          </>
        )}

        {/* ================= PESTAÑA INVENTARIO ================= */}
        {tab === 'inventario' && (
          <div className="space-y-3.5">
            <div className="relative">
              <Search size={18} className="absolute left-3 top-3 text-slate-400" />
              <input
                value={busquedaInv}
                onChange={(e) => setBusquedaInv(e.target.value)}
                placeholder="Buscar en inventario..."
                className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={catFiltroInv}
                onChange={(e) => setCatFiltroInv(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
              >
                <option value="Todas">Categoría: Todas</option>
                {categorias.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                value={ordenInv}
                onChange={(e) => setOrdenInv(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
              >
                <option value="recientes">Ordenar: Recientes</option>
                <option value="menor">Menor precio</option>
                <option value="mayor">Mayor precio</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={abrirNuevoProducto}
                style={{ backgroundColor: colorMarca }}
                className="py-2.5 rounded-xl text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Plus size={16} /> Producto
              </button>
              <button
                onClick={() => setModalProveedores(true)}
                style={{ borderColor: colorMarca, color: colorMarca }}
                className="py-2.5 rounded-xl bg-white dark:bg-slate-900 border text-sm font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Truck size={16} /> Proveedores
              </button>
            </div>

            {inventarioFiltrado.length === 0 ? (
              <div className="text-center py-10 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
                <Package size={36} className="mx-auto text-slate-400 mb-2" />
                <p className="text-sm text-slate-500">No hay productos en esta vista.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {inventarioFiltrado.map((p) => {
                  const fotoPortada = p.fotos?.[0] || p.foto
                  const agotado = (Number(p.stock) || 0) <= 0
                  const stockBajo = !agotado && p.stock <= 2
                  const prov = proveedores.find((pr) => pr.id === p.proveedorId)
                  return (
                    <div
                      key={p.id}
                      className={`bg-white dark:bg-slate-900 rounded-2xl p-3 border flex items-center justify-between gap-2 ${
                        agotado
                          ? 'border-red-300 dark:border-red-800'
                          : stockBajo
                          ? 'border-amber-400 dark:border-amber-600'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {fotoPortada ? (
                          <img
                            src={fotoPortada}
                            alt={p.nombre}
                            onClick={() => abrirVisorFotos(p)}
                            className="w-12 h-12 rounded-xl object-contain bg-slate-50 cursor-pointer shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                            <Package size={20} />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold text-sm truncate">{p.nombre}</p>
                          <p className="text-xs text-slate-500">
                            {formatoPeso(p.precio)} •{' '}
                            <span
                              className={
                                agotado
                                  ? 'text-red-600 font-bold'
                                  : stockBajo
                                  ? 'text-amber-600 font-bold'
                                  : 'text-emerald-600 font-semibold'
                              }
                            >
                              {agotado ? 'Agotado' : `${p.stock} disp.`}
                            </span>
                            {prov ? ` • ${prov.nombre}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <button
                          onClick={() =>
                            descargarFlyerProducto({
                              producto: p,
                              nombreNegocio: nombreMostrado,
                              logoNegocio,
                              whatsapp: whatsappActivo
                            })
                          }
                          className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600"
                          title="Flyer para estado de WhatsApp"
                        >
                          <ImageIcon size={16} />
                        </button>
                        {(agotado || stockBajo || p.proveedorId) && (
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
                          title="Editar"
                        >
                          <Edit3 size={16} />
                        </button>
                        <button
                          onClick={() => eliminarProducto(p.id)}
                          className="p-2 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600"
                          title="Eliminar"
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

        {/* ================= PESTAÑA CLIENTES (CARTERA + PRÉSTAMOS + CREAR CLIENTE) ================= */}
        {tab === 'clientes' && (
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-1.5 bg-white dark:bg-slate-900 p-1 rounded-2xl border border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setSubTabClientes('cartera')}
                style={subTabClientes === 'cartera' ? { backgroundColor: colorMarca } : undefined}
                className={`py-2 rounded-xl text-sm font-bold transition ${
                  subTabClientes === 'cartera' ? 'text-white' : 'text-slate-500'
                }`}
              >
                Cartera
              </button>
              <button
                onClick={() => setSubTabClientes('prestamos')}
                style={subTabClientes === 'prestamos' ? { backgroundColor: colorMarca } : undefined}
                className={`py-2 rounded-xl text-sm font-bold transition ${
                  subTabClientes === 'prestamos' ? 'text-white' : 'text-slate-500'
                }`}
              >
                Préstamos
              </button>
            </div>

            {subTabClientes === 'cartera' ? (
              <>
                <div className="text-white rounded-2xl p-4 text-center" style={{ backgroundColor: colorMarca }}>
                  <p className="text-xs opacity-90">Total por cobrar</p>
                  <p className="text-3xl font-bold">{formatoPeso(totalPorCobrar)}</p>
                </div>

                {carteraOrdenada.length === 0 ? (
                  <div className="text-center py-10 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-500 text-sm">
                    No tienes clientes fiados pendientes.
                  </div>
                ) : (
                  carteraOrdenada.map((c) => {
                    const saldo = c.total - c.abonado
                    const est = estadoVencimiento(c)
                    const badgeColor =
                      est.tipo === 'vencido'
                        ? 'bg-red-600 text-white'
                        : est.tipo === 'pronto'
                        ? 'bg-amber-500 text-white'
                        : est.tipo === 'pagado'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'

                    return (
                      <div
                        key={c.id}
                        className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-2.5"
                      >
                        <div
                          onClick={() => abrirFichaCliente(c)}
                          className="flex justify-between items-start cursor-pointer"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-bold text-base">{c.cliente}</h3>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${badgeColor}`}>
                                {est.label}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              Vence: {new Date(c.vencimiento).toLocaleDateString('es-CO')}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className={`font-bold text-lg ${saldo === 0 ? 'text-emerald-600' : 'text-slate-900 dark:text-white'}`}>
                              {saldo === 0 ? '$0' : formatoPeso(saldo)}
                            </p>
                            <span className="text-[11px] inline-flex items-center gap-0.5 font-medium" style={{ color: colorMarca }}>
                              <Eye size={12} /> Ver historial
                            </span>
                          </div>
                        </div>

                        {saldo > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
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
                                  style={{ backgroundColor: colorMarca }}
                                  className="px-3 py-1.5 rounded-xl text-white text-sm font-semibold"
                                >
                                  Abonar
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
                                  style={{ backgroundColor: colorMarca }}
                                  className="flex-1 py-2 rounded-xl text-white text-xs font-bold"
                                >
                                  Registrar abono
                                </button>
                                <button
                                  onClick={() => cobrarWhatsapp(c)}
                                  className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                                >
                                  <Share2 size={14} /> Cobrar WhatsApp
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

            {/* BOTÓN FLOTANTE + CREAR CLIENTE */}
            <button
              onClick={() => setModalNuevoCliente(true)}
              style={{ backgroundColor: colorMarca }}
              className="fixed bottom-20 right-4 z-30 px-4 py-3 rounded-full text-white font-bold text-sm shadow-lg inline-flex items-center gap-1.5"
            >
              <UserPlus size={18} /> Crear cliente
            </button>
          </div>
        )}

        {/* ================= PESTAÑA RESUMEN ================= */}
        {tab === 'resumen' && (
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-1.5 bg-white dark:bg-slate-900 p-1 rounded-2xl border border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setSubTabResumen('balance')}
                style={subTabResumen === 'balance' ? { backgroundColor: colorMarca } : undefined}
                className={`py-2 rounded-xl text-sm font-bold transition ${
                  subTabResumen === 'balance' ? 'text-white' : 'text-slate-500'
                }`}
              >
                Balance
              </button>
              <button
                onClick={() => setSubTabResumen('gastos')}
                className={`py-2 rounded-xl text-sm font-bold transition ${
                  subTabResumen === 'gastos' ? 'bg-amber-600 text-white' : 'text-slate-500'
                }`}
              >
                Gastos
              </button>
            </div>

            {subTabResumen === 'balance' ? (
              <>
                <div className="flex flex-wrap gap-2 justify-between items-center">
                  <div className="flex bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
                    <button
                      onClick={() => setPeriodoResumen('diario')}
                      style={periodoResumen === 'diario' ? { backgroundColor: colorMarca } : undefined}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                        periodoResumen === 'diario' ? 'text-white' : 'text-slate-500'
                      }`}
                    >
                      Hoy
                    </button>
                    <button
                      onClick={() => setPeriodoResumen('mensual')}
                      style={periodoResumen === 'mensual' ? { backgroundColor: colorMarca } : undefined}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                        periodoResumen === 'mensual' ? 'text-white' : 'text-slate-500'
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
                    <p className="text-xs text-slate-500">Vendido</p>
                    <p className="text-2xl font-bold" style={{ color: colorMarca }}>
                      {formatoPeso(totalVentasPeriodo)}
                    </p>
                    <p className="text-xs text-slate-500">{ventasPeriodo.length} ventas</p>
                  </div>
                  <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800">
                    <p className="text-xs text-slate-500">Gastos</p>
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
                    <p className="text-xs text-slate-500">Por cobrar</p>
                    <p className="text-2xl font-bold text-red-600">{formatoPeso(totalPorCobrar)}</p>
                  </div>
                </div>

                <button
                  onClick={() =>
                    descargarReporteResumen({
                      nombreNegocio: nombreMostrado,
                      periodo: periodoResumen,
                      vista: vistaResumen,
                      totalVentas: totalVentasPeriodo,
                      totalGastos: totalGastosPeriodo,
                      neto: netoPeriodo,
                      porCobrar: totalPorCobrar,
                      cantVentas: ventasPeriodo.length,
                      cantGastos: gastosPeriodo.length,
                      porMetodo,
                      porCategoria
                    })
                  }
                  style={{ borderColor: colorMarca, color: colorMarca }}
                  className="w-full py-2.5 rounded-xl bg-white dark:bg-slate-900 border font-bold text-sm inline-flex items-center justify-center gap-2"
                >
                  <Download size={16} /> Descargar reporte ({vistaResumen})
                </button>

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

                <div className="space-y-2">
                  <h3 className="font-bold text-sm">
                    Ventas {periodoResumen === 'diario' ? 'de hoy' : 'del mes'} (ver recibo)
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
                          <span className="font-bold" style={{ color: colorMarca }}>
                            {formatoPeso(v.total)}
                          </span>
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
              </>
            ) : (
              <div className="space-y-3">
                <form
                  onSubmit={registrarGasto}
                  className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-2.5"
                >
                  <h3 className="font-bold text-sm flex items-center gap-2">
                    <TrendingDown size={16} className="text-amber-600" />
                    Registrar gasto
                  </h3>
                  <input
                    required
                    value={gastoConcepto}
                    onChange={(e) => setGastoConcepto(e.target.value)}
                    placeholder="Concepto (ej. Bolsas, transporte)"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  />
                  <input
                    required
                    type="number"
                    value={gastoMonto}
                    onChange={(e) => setGastoMonto(e.target.value)}
                    placeholder="Valor ($)"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  />
                  <button className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm">
                    Guardar gasto
                  </button>
                </form>

                <div className="space-y-2">
                  {gastos.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-6 bg-white dark:bg-slate-900 rounded-2xl border">
                      No has registrado gastos.
                    </p>
                  ) : (
                    gastos.map((g) => (
                      <div
                        key={g.id}
                        className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 flex justify-between items-center"
                      >
                        <div>
                          <p className="font-semibold text-sm">{g.concepto}</p>
                          <p className="text-xs text-slate-500">
                            {new Date(g.fecha).toLocaleDateString('es-CO')}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-amber-600">-{formatoPeso(g.monto)}</span>
                          <button
                            onClick={() => eliminarGasto(g.id)}
                            className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* MODAL CREAR CLIENTE */}
      {modalNuevoCliente && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={crearCliente}
            className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl p-5 space-y-3 border border-slate-200 dark:border-slate-800"
          >
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base flex items-center gap-2">
                <UserPlus size={18} style={{ color: colorMarca }} /> Crear cliente
              </h3>
              <button type="button" onClick={() => setModalNuevoCliente(false)} className="text-slate-400">
                <X size={18} />
              </button>
            </div>
            <input
              required
              value={nuevoCliNombre}
              onChange={(e) => setNuevoCliNombre(e.target.value)}
              placeholder="Nombre completo del cliente"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
            <input
              type="tel"
              value={nuevoCliTel}
              onChange={(e) => setNuevoCliTel(e.target.value)}
              placeholder="WhatsApp (ej. 3164847433)"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
            <button
              style={{ backgroundColor: colorMarca }}
              className="w-full py-2.5 rounded-xl text-white font-bold text-sm"
            >
              Guardar cliente
            </button>
          </form>
        </div>
      )}

      {/* MODAL AVISO PRODUCTO AGOTADO */}
      {prodAgotadoAviso && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl p-5 space-y-3 border border-slate-200 dark:border-slate-800 text-center">
            <AlertTriangle size={36} className="mx-auto text-amber-500" />
            <h3 className="font-bold text-base">Sin existencias</h3>
            <p className="text-sm text-slate-500">
              No tienes unidades disponibles de <strong>{prodAgotadoAviso.nombre}</strong>.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                onClick={() => {
                  const p = prodAgotadoAviso
                  setProdAgotadoAviso(null)
                  setTab('inventario')
                  editarProducto(p)
                }}
                className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-xs"
              >
                Sumar stock
              </button>
              <button
                onClick={() => {
                  setRapidaNombre(prodAgotadoAviso.nombre)
                  setRapidaPrecio(String(prodAgotadoAviso.precio))
                  setProdAgotadoAviso(null)
                  setModalRapida(true)
                }}
                style={{ backgroundColor: colorMarca }}
                className="py-2.5 rounded-xl text-white font-bold text-xs"
              >
                Ir a Venta rápida
              </button>
            </div>
            <button
              onClick={() => setProdAgotadoAviso(null)}
              className="w-full py-2 text-xs text-slate-500 font-medium"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}

      {/* VISOR DE FOTOS A PANTALLA COMPLETA */}
      {visorFoto && (
        <div
          onClick={() => setVisorFoto(null)}
          className="fixed inset-0 z-[60] bg-black/95 flex flex-col justify-between p-4"
        >
          <div className="flex justify-between items-center text-white">
            <div>
              <h3 className="font-bold text-base">{visorFoto.producto.nombre}</h3>
              <p className="text-xs text-slate-300">
                Foto {visorFoto.idx + 1} de {visorFoto.fotos.length} • {formatoPeso(visorFoto.producto.precio)}
              </p>
            </div>
            <button
              onClick={() => setVisorFoto(null)}
              className="p-2 rounded-full bg-white/20 text-white"
            >
              <X size={22} />
            </button>
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex-1 flex items-center justify-center my-2"
          >
            {visorFoto.fotos.length > 1 && (
              <button
                onClick={() =>
                  setVisorFoto({
                    ...visorFoto,
                    idx: (visorFoto.idx - 1 + visorFoto.fotos.length) % visorFoto.fotos.length
                  })
                }
                className="absolute left-1 p-2 rounded-full bg-white/20 text-white"
              >
                <ChevronLeft size={24} />
              </button>
            )}

            <img
              src={visorFoto.fotos[visorFoto.idx]}
              alt={visorFoto.producto.nombre}
              className="max-w-full max-h-[75vh] object-contain rounded-xl"
            />

            {visorFoto.fotos.length > 1 && (
              <button
                onClick={() =>
                  setVisorFoto({
                    ...visorFoto,
                    idx: (visorFoto.idx + 1) % visorFoto.fotos.length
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
              onClick={() =>
                descargarFlyerProducto({
                  producto: visorFoto.producto,
                  nombreNegocio: nombreMostrado,
                  logoNegocio,
                  whatsapp: whatsappActivo
                })
              }
              style={{ backgroundColor: colorMarca }}
              className="w-full max-w-sm py-3 rounded-xl text-white font-bold text-sm inline-flex items-center justify-center gap-2"
            >
              <ImageIcon size={16} /> Descargar flyer para estado
            </button>
          </div>
        </div>
      )}

      {/* MODAL CATÁLOGO */}
      {modalCatalogo && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl p-5 space-y-3 border border-slate-200 dark:border-slate-800">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base">Compartir Catálogo</h3>
              <button onClick={() => setModalCatalogo(false)} className="text-slate-400">
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Envía este enlace a tus clientes para que vean fotos completas, armen su carrito y te pidan directo a tu WhatsApp.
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
              style={{ backgroundColor: colorMarca }}
              className="w-full py-2.5 rounded-xl text-white font-bold text-sm inline-flex items-center justify-center gap-2"
            >
              <Share2 size={16} /> Enviar enlace por WhatsApp
            </button>
            <button
              onClick={() =>
                descargarFlyerTienda({
                  nombreNegocio: nombreMostrado,
                  logoNegocio,
                  whatsapp: whatsappActivo,
                  productos
                })
              }
              className="w-full py-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-300 dark:border-sky-800 text-sky-700 dark:text-sky-300 font-bold text-sm inline-flex items-center justify-center gap-2"
            >
              <ImageIcon size={16} /> Descargar imagen de la tienda (Estados)
            </button>
          </div>
        </div>
      )}

      {/* MODAL FICHA DEL CLIENTE */}
      {clienteDetalle && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl p-5 space-y-3 border border-slate-200 dark:border-slate-800 my-auto">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base">Historial de {clienteDetalle.cliente}</h3>
              <button onClick={() => setClienteDetalle(null)} className="text-slate-400">
                <X size={18} />
              </button>
            </div>

            {editClienteMode ? (
              <form onSubmit={guardarEdicionCliente} className="space-y-2.5">
                <input
                  required
                  value={editCliNombre}
                  onChange={(e) => setEditCliNombre(e.target.value)}
                  placeholder="Nombre del cliente"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
                <input
                  value={editCliTel}
                  onChange={(e) => setEditCliTel(e.target.value)}
                  placeholder="WhatsApp"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
                <div>
                  <label className="text-xs text-slate-500">Fecha límite de pago</label>
                  <input
                    type="date"
                    value={editCliVenc}
                    onChange={(e) => setEditCliVenc(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    style={{ backgroundColor: colorMarca }}
                    className="flex-1 py-2 rounded-xl text-white font-bold text-sm"
                  >
                    Guardar
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditClienteMode(false)}
                    className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-sm"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl text-xs space-y-1">
                  <p><strong>Compró:</strong> {clienteDetalle.concepto || 'Compra fiada'}</p>
                  <p><strong>Fecha compra:</strong> {new Date(clienteDetalle.fecha).toLocaleDateString('es-CO')}</p>
                  <p><strong>Fecha límite:</strong> {new Date(clienteDetalle.vencimiento).toLocaleDateString('es-CO')}</p>
                  <p><strong>Total:</strong> {formatoPeso(clienteDetalle.total)} • <strong>Saldo:</strong> {formatoPeso(clienteDetalle.total - clienteDetalle.abonado)}</p>
                </div>

                <div>
                  <p className="text-xs font-bold mb-1">Abonos realizados</p>
                  {(clienteDetalle.abonos || []).length === 0 ? (
                    <p className="text-xs text-slate-500">Aún no ha realizado abonos.</p>
                  ) : (
                    <div className="space-y-1 max-h-40 overflow-y-auto">
                      {clienteDetalle.abonos.map((ab, i) => (
                        <div key={i} className="flex justify-between text-xs bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-lg">
                          <span>{new Date(ab.fecha).toLocaleDateString('es-CO')}</span>
                          <span className="font-bold text-emerald-600">{formatoPeso(ab.monto)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() => setEditClienteMode(true)}
                    className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-xs inline-flex items-center justify-center gap-1"
                  >
                    <Edit3 size={14} /> Editar datos
                  </button>
                  <button
                    onClick={() => eliminarCuentaCartera(clienteDetalle.id)}
                    className="flex-1 py-2 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 font-bold text-xs inline-flex items-center justify-center gap-1"
                  >
                    <Trash2 size={14} /> Eliminar
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* MODAL CUENTA (CON EXTRACCIÓN AUTOMÁTICA DE COLOR DEL LOGO) */}
      {modalCuenta && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={guardarCuenta}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl p-5 space-y-3.5 border border-slate-200 dark:border-slate-800 my-auto"
          >
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base flex items-center gap-2">
                <User size={18} style={{ color: colorMarca }} /> Mi cuenta y negocio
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
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Logo del negocio (adapta el color automáticamente)
              </label>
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
                      if (file) {
                        const logoData = await comprimirLogo(file)
                        setLogoNegocio(logoData)
                        const colorExtraido = await extraerColorLogo(logoData)
                        setColorMarca(colorExtraido)
                      }
                    }}
                  />
                </label>
                {logoNegocio && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogoNegocio('')
                      setColorMarca('#059669')
                    }}
                    className="text-xs text-red-500 font-medium"
                  >
                    Quitar
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
              <p className="text-xs font-semibold flex items-center gap-1">
                <KeyRound size={14} style={{ color: colorMarca }} /> Cambiar PIN de acceso (opcional)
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

            <button
              style={{ backgroundColor: colorMarca }}
              className="w-full py-2.5 rounded-xl text-white font-bold text-sm"
            >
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
                <Truck size={18} style={{ color: colorMarca }} /> Mis Proveedores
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
                <button
                  style={{ backgroundColor: colorMarca }}
                  className="px-4 py-2 rounded-xl text-white font-semibold text-sm"
                >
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

            <input
              required
              value={prodNombre}
              onChange={(e) => setProdNombre(e.target.value)}
              placeholder="Nombre del producto"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />

            <div className="flex gap-2">
              <select
                value={prodCat}
                onChange={(e) => setProdCat(e.target.value)}
                className="flex-1 px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                {categorias.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  setMostrarNuevaCat(!mostrarNuevaCat)
                  setErrorCat('')
                }}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold whitespace-nowrap"
              >
                + Categoría
              </button>
            </div>

            {mostrarNuevaCat && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-2">
                <div className="flex gap-2">
                  <input
                    value={nuevaCat}
                    onChange={(e) => {
                      setNuevaCat(e.target.value)
                      setErrorCat('')
                    }}
                    placeholder="Nueva categoría (ej. Cobijas)"
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <button
                    type="button"
                    onClick={agregarCategoria}
                    style={{ backgroundColor: colorMarca }}
                    className="px-3 py-1.5 rounded-lg text-white font-bold text-xs"
                  >
                    Crear
                  </button>
                </div>
                {errorCat && <p className="text-xs text-red-600 font-medium">{errorCat}</p>}
                <div className="flex flex-wrap gap-1.5">
                  {categorias.map((c) => (
                    <span
                      key={c}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border text-[11px]"
                    >
                      {c}
                      {c !== 'General' && (
                        <button type="button" onClick={() => eliminarCategoria(c)} className="text-red-500">
                          <X size={12} />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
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
                placeholder="Costo ($)"
                className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
              <input
                type="number"
                value={prodStock}
                onChange={(e) => setProdStock(e.target.value)}
                placeholder="Stock disponible"
                className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
              <select
                value={prodProvId}
                onChange={(e) => setProdProvId(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="">Proveedor</option>
                {proveedores.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.nombre}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              rows={2}
              value={prodDesc}
              onChange={(e) => setProdDesc(e.target.value)}
              placeholder="Descripción (ej. Algodón 100%, incluye 2 fundas)"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm resize-none"
            />

            <GestorFotos fotos={prodFotos} onChange={setProdFotos} />

            <button
              style={{ backgroundColor: colorMarca }}
              className="w-full py-2.5 rounded-xl text-white font-bold text-sm"
            >
              {editId ? 'Guardar cambios' : 'Guardar producto'}
            </button>
          </form>
        </div>
      )}

      {/* MODAL VENTA RÁPIDA */}
      {modalRapida && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={agregarVentaRapida}
            className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl p-5 space-y-3 border border-slate-200 dark:border-slate-800"
          >
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base">Venta rápida</h3>
              <button type="button" onClick={() => setModalRapida(false)} className="text-slate-400">
                <X size={18} />
              </button>
            </div>
            <input
              required
              value={rapidaNombre}
              onChange={(e) => setRapidaNombre(e.target.value)}
              placeholder="Producto o concepto"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
            <input
              required
              type="number"
              value={rapidaPrecio}
              onChange={(e) => setRapidaPrecio(e.target.value)}
              placeholder="Valor ($)"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
            <button
              style={{ backgroundColor: colorMarca }}
              className="w-full py-2.5 rounded-xl text-white font-bold text-sm"
            >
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
              style={active ? { color: colorMarca } : undefined}
              className={`outline-none focus:outline-none flex flex-col items-center gap-1 text-[11px] font-semibold ${
                active ? '' : 'text-slate-500'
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
