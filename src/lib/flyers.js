const formatoPeso = (valor) =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0
  }).format(Number(valor) || 0)

const cargarImagen = (src) =>
  new Promise((resolve) => {
    if (!src) return resolve(null)
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })

const dibujarContain = (ctx, img, x, y, w, h) => {
  if (!img) return
  const scale = Math.min(w / img.width, h / img.height)
  const dw = img.width * scale
  const dh = img.height * scale
  const dx = x + (w - dw) / 2
  const dy = y + (h - dh) / 2
  ctx.drawImage(img, dx, dy, dw, dh)
}

const dividirLineas = (ctx, texto, maxAncho, fuente) => {
  ctx.font = fuente
  const palabras = String(texto || '').split(' ')
  const lineas = []
  let actual = ''
  for (const palabra of palabras) {
    const prueba = actual ? `${actual} ${palabra}` : palabra
    if (ctx.measureText(prueba).width > maxAncho && actual) {
      lineas.push(actual)
      actual = palabra
    } else {
      actual = prueba
    }
  }
  if (actual) lineas.push(actual)
  return lineas
}

const descargarCanvas = (canvas, nombreArchivo) => {
  const enlace = document.createElement('a')
  enlace.download = nombreArchivo
  enlace.href = canvas.toDataURL('image/png')
  enlace.click()
}

// 1. FLYER INDIVIDUAL DE PRODUCTO (VERTICAL 9:16 PARA ESTADOS DE WHATSAPP)
export async function descargarFlyerProducto({ producto, nombreNegocio, logoNegocio, whatsapp }) {
  const W = 1080
  const H = 1920
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')

  // Fondo degradado suave
  const grad = ctx.createLinearGradient(0, 0, 0, H)
  grad.addColorStop(0, '#059669')
  grad.addColorStop(0.28, '#047857')
  grad.addColorStop(0.28, '#F8FAFC')
  grad.addColorStop(1, '#F1F5F9')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, H)

  // Logo y nombre del negocio arriba
  const logoImg = await cargarImagen(logoNegocio)
  if (logoImg) {
    ctx.fillStyle = '#FFFFFF'
    ctx.beginPath()
    ctx.roundRect(W / 2 - 70, 75, 140, 140, 28)
    ctx.fill()
    dibujarContain(ctx, logoImg, W / 2 - 60, 85, 120, 120)
  }

  ctx.fillStyle = '#FFFFFF'
  ctx.font = 'bold 54px Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(nombreNegocio || 'AlDía', W / 2, logoImg ? 290 : 190)

  ctx.fillStyle = '#D1FAE5'
  ctx.font = 'bold 30px Arial, sans-serif'
  ctx.fillText('¡DISPONIBLE PARA ENTREGA!', W / 2, logoImg ? 345 : 250)

  // Tarjeta blanca central con foto completa (sin recortes)
  ctx.fillStyle = '#FFFFFF'
  ctx.beginPath()
  ctx.roundRect(70, 400, W - 140, 1180, 44)
  ctx.fill()
  ctx.strokeStyle = '#E2E8F0'
  ctx.lineWidth = 4
  ctx.stroke()

  const fotoSrc = producto.fotos?.[0] || producto.foto
  const fotoImg = await cargarImagen(fotoSrc)
  ctx.fillStyle = '#F8FAFC'
  ctx.beginPath()
  ctx.roundRect(110, 440, W - 220, 760, 32)
  ctx.fill()

  if (fotoImg) {
    dibujarContain(ctx, fotoImg, 130, 460, W - 260, 720)
  } else {
    ctx.fillStyle = '#94A3B8'
    ctx.font = 'bold 38px Arial, sans-serif'
    ctx.fillText('Sin foto', W / 2, 830)
  }

  // Categoría
  ctx.fillStyle = '#059669'
  ctx.font = 'bold 30px Arial, sans-serif'
  ctx.fillText(String(producto.categoria || 'General').toUpperCase(), W / 2, 1265)

  // Nombre del producto
  ctx.fillStyle = '#0F172A'
  const lineasNombre = dividirLineas(ctx, producto.nombre, W - 220, 'bold 52px Arial, sans-serif').slice(0, 2)
  let y = 1340
  for (const linea of lineasNombre) {
    ctx.fillText(linea, W / 2, y)
    y += 62
  }

  // Precio destacado
  ctx.fillStyle = '#ECFDF5'
  ctx.beginPath()
  ctx.roundRect(220, 1445, W - 440, 105, 28)
  ctx.fill()
  ctx.fillStyle = '#059669'
  ctx.font = 'bold 64px Arial, sans-serif'
  ctx.fillText(formatoPeso(producto.precio), W / 2, 1518)

  // Pie con WhatsApp
  ctx.fillStyle = '#059669'
  ctx.beginPath()
  ctx.roundRect(110, 1650, W - 220, 120, 32)
  ctx.fill()
  ctx.fillStyle = '#FFFFFF'
  ctx.font = 'bold 40px Arial, sans-serif'
  const telTexto = whatsapp ? `Pídelo al WhatsApp: ${whatsapp}` : '¡Escríbeme por WhatsApp para pedirlo!'
  ctx.fillText(telTexto, W / 2, 1724)

  ctx.fillStyle = '#64748B'
  ctx.font = '26px Arial, sans-serif'
  ctx.fillText('Catálogo actualizado con AlDía', W / 2, 1850)

  const nombreArchivo = `flyer_${String(producto.nombre || 'producto').replace(/[^a-z0-9]/gi, '_').toLowerCase()}.png`
  descargarCanvas(canvas, nombreArchivo)
}

// 2. FLYER DE LA TIENDA / CATÁLOGO (VERTICAL 9:16 PARA ESTADOS O CLIENTES)
export async function descargarFlyerTienda({ nombreNegocio, logoNegocio, whatsapp, productos = [] }) {
  const W = 1080
  const H = 1920
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')

  // Fondo esmeralda elegante
  const grad = ctx.createLinearGradient(0, 0, 0, H)
  grad.addColorStop(0, '#047857')
  grad.addColorStop(1, '#064E3B')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, H)

  // Logo
  const logoImg = await cargarImagen(logoNegocio)
  if (logoImg) {
    ctx.fillStyle = '#FFFFFF'
    ctx.beginPath()
    ctx.roundRect(W / 2 - 90, 110, 180, 180, 36)
    ctx.fill()
    dibujarContain(ctx, logoImg, W / 2 - 78, 122, 156, 156)
  }

  ctx.textAlign = 'center'
  ctx.fillStyle = '#FFFFFF'
  ctx.font = 'bold 68px Arial, sans-serif'
  ctx.fillText(nombreNegocio || 'AlDía', W / 2, logoImg ? 380 : 250)

  ctx.fillStyle = '#A7F3D0'
  ctx.font = 'bold 38px Arial, sans-serif'
  ctx.fillText('✨ ¡CONOCE NUESTRO CATÁLOGO EN LÍNEA! ✨', W / 2, logoImg ? 450 : 320)

  // Cuadrícula con hasta 4 productos destacados
  const disponibles = productos.filter((p) => Number(p.stock) > 0 && (p.fotos?.[0] || p.foto)).slice(0, 4)
  const imgs = await Promise.all(disponibles.map((p) => cargarImagen(p.fotos?.[0] || p.foto)))

  ctx.fillStyle = '#FFFFFF'
  ctx.beginPath()
  ctx.roundRect(70, 520, W - 140, 960, 44)
  ctx.fill()

  if (disponibles.length > 0) {
    const posiciones = [
      { x: 110, y: 560 },
      { x: 560, y: 560 },
      { x: 110, y: 1020 },
      { x: 560, y: 1020 }
    ]
    disponibles.forEach((p, idx) => {
      const pos = posiciones[idx]
      ctx.fillStyle = '#F8FAFC'
      ctx.beginPath()
      ctx.roundRect(pos.x, pos.y, 410, 340, 24)
      ctx.fill()
      dibujarContain(ctx, imgs[idx], pos.x + 15, pos.y + 15, 380, 310)

      ctx.fillStyle = '#0F172A'
      ctx.font = 'bold 28px Arial, sans-serif'
      ctx.fillText(String(p.nombre).slice(0, 22), pos.x + 205, pos.y + 382)

      ctx.fillStyle = '#059669'
      ctx.font = 'bold 32px Arial, sans-serif'
      ctx.fillText(formatoPeso(p.precio), pos.x + 205, pos.y + 422)
    })
  } else {
    ctx.fillStyle = '#475569'
    ctx.font = 'bold 42px Arial, sans-serif'
    ctx.fillText('Productos disponibles con envío rápido', W / 2, 980)
    ctx.font = '32px Arial, sans-serif'
    ctx.fillText('Pide el enlace del catálogo por WhatsApp', W / 2, 1050)
  }

  // Botón inferior
  ctx.fillStyle = '#FFFFFF'
  ctx.beginPath()
  ctx.roundRect(110, 1560, W - 220, 140, 36)
  ctx.fill()
  ctx.fillStyle = '#047857'
  ctx.font = 'bold 42px Arial, sans-serif'
  ctx.fillText('📲 Haz tu pedido fácil por WhatsApp', W / 2, 1625)
  ctx.font = 'bold 34px Arial, sans-serif'
  ctx.fillText(whatsapp ? `WhatsApp: ${whatsapp}` : '¡Pídeme el enlace aquí!', W / 2, 1678)

  descargarCanvas(canvas, 'flyer_catalogo_tienda.png')
}

// 3. REPORTE DESCARGABLE DE RESUMEN (SENCILLO O DETALLADO)
export function descargarReporteResumen({
  nombreNegocio,
  periodo,
  vista,
  totalVentas,
  totalGastos,
  neto,
  porCobrar,
  cantVentas,
  cantGastos,
  porMetodo,
  porCategoria
}) {
  const W = 800
  const cats = Object.entries(porCategoria || {})
  const extraDetallado = vista === 'detallado' ? 280 + cats.length * 36 : 0
  const H = 620 + extraDetallado

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, W, H)

  ctx.strokeStyle = '#CBD5E1'
  ctx.lineWidth = 3
  ctx.strokeRect(20, 20, W - 40, H - 40)

  let y = 76
  ctx.textAlign = 'center'
  ctx.fillStyle = '#059669'
  ctx.font = 'bold 36px Arial, sans-serif'
  ctx.fillText(nombreNegocio || 'AlDía', W / 2, y)

  y += 36
  ctx.fillStyle = '#334155'
  ctx.font = 'bold 20px Arial, sans-serif'
  const tituloPeriodo = periodo === 'diario' ? 'CONSOLIDADO DIARIO (HOY)' : 'CONSOLIDADO MENSUAL (ESTE MES)'
  ctx.fillText(`${tituloPeriodo} — ${vista.toUpperCase()}`, W / 2, y)

  y += 28
  ctx.fillStyle = '#64748B'
  ctx.font = '18px Arial, sans-serif'
  ctx.fillText(`Generado el ${new Date().toLocaleString('es-CO')}`, W / 2, y)

  // 4 tarjetas de resumen
  const cajas = [
    { label: `Vendido (${cantVentas} ventas)`, valor: formatoPeso(totalVentas), color: '#059669', x: 50, y: 180 },
    { label: `Gastos (${cantGastos} gastos)`, valor: formatoPeso(totalGastos), color: '#D97706', x: 415, y: 180 },
    { label: 'Balance neto', valor: formatoPeso(neto), color: neto >= 0 ? '#059669' : '#DC2626', x: 50, y: 310 },
    { label: 'Total por cobrar', valor: formatoPeso(porCobrar), color: '#DC2626', x: 415, y: 310 }
  ]

  cajas.forEach((c) => {
    ctx.fillStyle = '#F8FAFC'
    ctx.beginPath()
    ctx.roundRect(c.x, c.y, 335, 110, 16)
    ctx.fill()
    ctx.strokeStyle = '#E2E8F0'
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.textAlign = 'left'
    ctx.fillStyle = '#64748B'
    ctx.font = 'bold 17px Arial, sans-serif'
    ctx.fillText(c.label, c.x + 20, c.y + 38)

    ctx.fillStyle = c.color
    ctx.font = 'bold 32px Arial, sans-serif'
    ctx.fillText(c.valor, c.x + 20, c.y + 84)
  })

  y = 465
  if (vista === 'detallado') {
    ctx.textAlign = 'left'
    ctx.fillStyle = '#0F172A'
    ctx.font = 'bold 22px Arial, sans-serif'
    ctx.fillText('Desglose por método de pago', 50, y)
    y += 34

    const metodos = [
      ['Efectivo', porMetodo?.efectivo || 0],
      ['Transferencia', porMetodo?.transferencia || 0],
      ['Fiado / Crédito', porMetodo?.fiado || 0]
    ]
    ctx.font = '20px Arial, sans-serif'
    metodos.forEach(([nom, val]) => {
      ctx.fillStyle = '#475569'
      ctx.textAlign = 'left'
      ctx.fillText(nom, 50, y)
      ctx.fillStyle = '#0F172A'
      ctx.textAlign = 'right'
      ctx.fillText(formatoPeso(val), W - 50, y)
      y += 34
    })

    y += 20
    ctx.textAlign = 'left'
    ctx.fillStyle = '#0F172A'
    ctx.font = 'bold 22px Arial, sans-serif'
    ctx.fillText('Ventas por categoría', 50, y)
    y += 34

    if (cats.length === 0) {
      ctx.fillStyle = '#64748B'
      ctx.font = '19px Arial, sans-serif'
      ctx.fillText('Sin ventas en este periodo.', 50, y)
      y += 34
    } else {
      ctx.font = '20px Arial, sans-serif'
      cats.forEach(([cat, val]) => {
        ctx.fillStyle = '#475569'
        ctx.textAlign = 'left'
        ctx.fillText(cat, 50, y)
        ctx.fillStyle = '#0F172A'
        ctx.textAlign = 'right'
        ctx.fillText(formatoPeso(val), W - 50, y)
        y += 34
      })
    }
  }

  ctx.textAlign = 'center'
  ctx.fillStyle = '#94A3B8'
  ctx.font = '16px Arial, sans-serif'
  ctx.fillText('Reporte generado con AlDía', W / 2, H - 45)

  descargarCanvas(canvas, `reporte_${periodo}_${vista}.png`)
}
