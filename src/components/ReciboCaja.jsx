import { useRef } from 'react'

const formatoPeso = (valor) =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0
  }).format(Number(valor) || 0)

export default function ReciboCaja({ recibo, nombreNegocio, logoNegocio, onCerrar }) {
  const areaReciboRef = useRef(null)

  if (!recibo) return null

  const totalVenta = Number(recibo.total) || 0
  const abonadoHoy = Number(recibo.abonadoHoy ?? recibo.total) || 0
  const saldoPendiente = Math.max(0, Number(recibo.saldoPendiente ?? totalVenta - abonadoHoy))
  const pagadoTotal = saldoPendiente === 0
  const fechaFormateada = new Date(recibo.fecha).toLocaleString('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short'
  })
  const fechaVencimiento =
    !pagadoTotal && recibo.vencimiento
      ? new Date(recibo.vencimiento).toLocaleDateString('es-CO', {
          dateStyle: 'medium'
        })
      : null

  const detalleTexto =
    recibo.concepto ||
    (recibo.items || [])
      .map((i) => `${i.qty}x ${i.nombre} (${formatoPeso(i.precio * i.qty)})`)
      .join(' • ')

  // BOTÓN 1: Dibujar recibo en Canvas HTML5 nativo y descargar PNG para WhatsApp
  const descargarImagenWhatsApp = () => {
    const ancho = 720
    const margen = 44
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')

    const dividirLineas = (texto, maxAncho, fuente) => {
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

    const lineasConcepto = dividirLineas(detalleTexto, ancho - margen * 2, '22px Arial, sans-serif')
    const extraVencimiento = fechaVencimiento ? 42 : 0
    const altoDinamico = 690 + lineasConcepto.length * 30 + extraVencimiento
    canvas.width = ancho
    canvas.height = altoDinamico

    // Fondo blanco sólido
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    // Borde exterior limpio
    ctx.strokeStyle = '#CBD5E1'
    ctx.lineWidth = 3
    ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36)

    let y = 74

    // Encabezado del negocio
    ctx.fillStyle = '#0F172A'
    ctx.font = 'bold 34px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(nombreNegocio || 'AlDía', ancho / 2, y)

    y += 32
    ctx.fillStyle = '#475569'
    ctx.font = 'bold 18px Arial, sans-serif'
    ctx.fillText('RECIBO DE CAJA / COMPROBANTE DE PAGO', ancho / 2, y)

    y += 26
    ctx.strokeStyle = '#E2E8F0'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(margen, y)
    ctx.lineTo(ancho - margen, y)
    ctx.stroke()

    // Número de recibo y fecha
    y += 38
    ctx.textAlign = 'left'
    ctx.fillStyle = '#0F172A'
    ctx.font = 'bold 22px Arial, sans-serif'
    ctx.fillText(`Recibo N.º: ${recibo.numero || 'RC-001'}`, margen, y)

    ctx.textAlign = 'right'
    ctx.fillStyle = '#475569'
    ctx.font = '19px Arial, sans-serif'
    ctx.fillText(fechaFormateada, ancho - margen, y)

    // Datos del cliente
    y += 44
    ctx.textAlign = 'left'
    ctx.fillStyle = '#64748B'
    ctx.font = 'bold 17px Arial, sans-serif'
    ctx.fillText('CLIENTE', margen, y)

    y += 28
    ctx.fillStyle = '#0F172A'
    ctx.font = 'bold 22px Arial, sans-serif'
    ctx.fillText(recibo.cliente || 'Cliente general', margen, y)

    if (recibo.telefono) {
      y += 26
      ctx.fillStyle = '#475569'
      ctx.font = '19px Arial, sans-serif'
      ctx.fillText(`WhatsApp: ${recibo.telefono}`, margen, y)
    }

    // Detalle del producto / concepto
    y += 42
    ctx.fillStyle = '#64748B'
    ctx.font = 'bold 17px Arial, sans-serif'
    ctx.fillText('DETALLE / CONCEPTO', margen, y)

    y += 30
    ctx.fillStyle = '#1E293B'
    ctx.font = '22px Arial, sans-serif'
    for (const linea of lineasConcepto) {
      ctx.fillText(linea, margen, y)
      y += 30
    }

    // Separador
    y += 14
    ctx.strokeStyle = '#CBD5E1'
    ctx.beginPath()
    ctx.moveTo(margen, y)
    ctx.lineTo(ancho - margen, y)
    ctx.stroke()

    // Valor Total de la Venta
    y += 44
    ctx.fillStyle = '#334155'
    ctx.font = 'bold 22px Arial, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText('Valor Total de la Venta:', margen, y)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#0F172A'
    ctx.fillText(formatoPeso(totalVenta), ancho - margen, y)

    // Caja VERDE: Pagado / Abonado hoy
    y += 24
    ctx.fillStyle = '#ECFDF5'
    ctx.fillRect(margen, y, ancho - margen * 2, 64)
    ctx.strokeStyle = '#059669'
    ctx.lineWidth = 2
    ctx.strokeRect(margen, y, ancho - margen * 2, 64)

    ctx.fillStyle = '#059669'
    ctx.font = 'bold 24px Arial, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText('PAGADO / ABONADO HOY:', margen + 18, y + 40)
    ctx.textAlign = 'right'
    ctx.fillText(formatoPeso(abonadoHoy), ancho - margen - 18, y + 40)

    // Caja ESTADO: Pagado total (VERDE) o Saldo pendiente (ROJO)
    y += 82
    if (pagadoTotal) {
      ctx.fillStyle = '#059669'
      ctx.fillRect(margen, y, ancho - margen * 2, 62)
      ctx.fillStyle = '#FFFFFF'
      ctx.font = 'bold 24px Arial, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('PAGADO EN SU TOTALIDAD ($0 PENDIENTE)', ancho / 2, y + 39)
    } else {
      const altoCajaRoja = fechaVencimiento ? 98 : 68
      ctx.fillStyle = '#FEF2F2'
      ctx.fillRect(margen, y, ancho - margen * 2, altoCajaRoja)
      ctx.strokeStyle = '#DC2626'
      ctx.lineWidth = 2.5
      ctx.strokeRect(margen, y, ancho - margen * 2, altoCajaRoja)

      ctx.fillStyle = '#DC2626'
      ctx.font = 'bold 24px Arial, sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText('SALDO PENDIENTE:', margen + 18, y + 42)
      ctx.textAlign = 'right'
      ctx.fillText(formatoPeso(saldoPendiente), ancho - margen - 18, y + 42)

      if (fechaVencimiento) {
        ctx.fillStyle = '#991B1B'
        ctx.font = 'bold 19px Arial, sans-serif'
        ctx.textAlign = 'left'
        ctx.fillText(`Fecha límite de pago: ${fechaVencimiento}`, margen + 18, y + 78)
      }
      y += extraVencimiento
    }

    // Pie de página
    y += 105
    ctx.fillStyle = '#64748B'
    ctx.font = '18px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('¡Gracias por su compra! Comprobante generado con AlDía', ancho / 2, y)

    const enlace = document.createElement('a')
    enlace.download = 'recibo_cliente.png'
    enlace.href = canvas.toDataURL('image/png')
    enlace.click()
  }

  // BOTÓN 2: Ventana aislada para Imprimir / Guardar PDF limpio con colores exactos
  const imprimirPDFLimpio = () => {
    const contenido = areaReciboRef.current?.innerHTML
    if (!contenido) return

    const ventana = window.open('', '_blank', 'width=800,height=900')
    if (!ventana) {
      alert('Permite las ventanas emergentes en tu navegador para imprimir el PDF.')
      return
    }

    ventana.document.write(`
      <!DOCTYPE html>
      <html lang="es">
        <head>
          <meta charset="UTF-8" />
          <title>Recibo ${recibo.numero || 'RC-001'}</title>
          <style>
            @page {
              size: letter;
              margin: 14mm;
            }
            * {
              box-sizing: border-box;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            body {
              margin: 0;
              padding: 0;
              background: #FFFFFF;
              font-family: Arial, Helvetica, sans-serif;
              color: #0F172A;
            }
            .contenedor-impresion {
              max-width: 520px;
              margin: 0 auto;
            }
          </style>
        </head>
        <body>
          <div class="contenedor-impresion">${contenido}</div>
          <script>
            window.onload = function() {
              window.focus();
              window.print();
              setTimeout(function() { window.close(); }, 400);
            };
          </script>
        </body>
      </html>
    `)
    ventana.document.close()
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-md my-auto space-y-3">
        {/* ÁREA AISLADA DEL RECIBO */}
        <div ref={areaReciboRef}>
          <div
            style={{
              backgroundColor: '#FFFFFF',
              color: '#0F172A',
              border: '1px solid #CBD5E1',
              borderRadius: '14px',
              padding: '24px',
              fontFamily: 'Arial, Helvetica, sans-serif'
            }}
          >
            {/* Encabezado */}
            <div
              style={{
                textAlign: 'center',
                borderBottom: '2px dashed #CBD5E1',
                paddingBottom: '14px',
                marginBottom: '14px'
              }}
            >
              {logoNegocio && (
                <img
                  src={logoNegocio}
                  alt="Logo"
                  style={{
                    width: '64px',
                    height: '64px',
                    objectFit: 'cover',
                    borderRadius: '10px',
                    margin: '0 auto 8px auto',
                    display: 'block'
                  }}
                />
              )}
              <div style={{ fontSize: '20px', fontWeight: 'bold', color: '#0F172A' }}>
                {nombreNegocio || 'AlDía'}
              </div>
              <div
                style={{
                  fontSize: '12px',
                  fontWeight: 'bold',
                  color: '#475569',
                  letterSpacing: '0.5px',
                  marginTop: '4px'
                }}
              >
                RECIBO DE CAJA / COMPROBANTE DE PAGO
              </div>
            </div>

            {/* Número y fecha */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '13px',
                marginBottom: '14px'
              }}
            >
              <div>
                <strong>Recibo N.º:</strong> {recibo.numero || 'RC-001'}
              </div>
              <div style={{ color: '#475569' }}>{fechaFormateada}</div>
            </div>

            {/* Cliente */}
            <div
              style={{
                backgroundColor: '#F8FAFC',
                border: '1px solid #E2E8F0',
                borderRadius: '8px',
                padding: '10px 12px',
                marginBottom: '14px',
                fontSize: '13px'
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 'bold', color: '#64748B' }}>CLIENTE</div>
              <div style={{ fontWeight: 'bold', fontSize: '15px', color: '#0F172A' }}>
                {recibo.cliente || 'Cliente general'}
              </div>
              {recibo.telefono && (
                <div style={{ color: '#475569', marginTop: '2px' }}>
                  WhatsApp: {recibo.telefono}
                </div>
              )}
            </div>

            {/* Detalle del producto */}
            <div style={{ marginBottom: '14px', fontSize: '13px' }}>
              <div style={{ fontSize: '11px', fontWeight: 'bold', color: '#64748B', marginBottom: '4px' }}>
                DETALLE DEL PRODUCTO / CONCEPTO
              </div>
              <div style={{ color: '#1E293B', lineHeight: '1.4' }}>{detalleTexto}</div>
            </div>

            {/* Totales */}
            <div
              style={{
                borderTop: '2px dashed #CBD5E1',
                paddingTop: '12px',
                fontSize: '14px'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginBottom: '10px',
                  color: '#334155'
                }}
              >
                <strong>Valor Total de la Venta:</strong>
                <strong style={{ color: '#0F172A' }}>{formatoPeso(totalVenta)}</strong>
              </div>

              {/* Valor pagado / abonado hoy en VERDE */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  backgroundColor: '#ECFDF5',
                  border: '1.5px solid #059669',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  marginBottom: '10px',
                  color: '#059669',
                  fontWeight: 'bold',
                  fontSize: '15px'
                }}
              >
                <span>PAGADO / ABONADO HOY:</span>
                <span>{formatoPeso(abonadoHoy)}</span>
              </div>

              {/* Saldo pendiente o Pagado en su totalidad */}
              {pagadoTotal ? (
                <div
                  style={{
                    backgroundColor: '#059669',
                    color: '#FFFFFF',
                    textAlign: 'center',
                    fontWeight: 'bold',
                    fontSize: '14px',
                    padding: '10px',
                    borderRadius: '8px'
                  }}
                >
                  PAGADO EN SU TOTALIDAD
                </div>
              ) : (
                <div
                  style={{
                    backgroundColor: '#FEF2F2',
                    border: '1.5px solid #DC2626',
                    borderRadius: '8px',
                    padding: '10px 12px',
                    color: '#DC2626'
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontWeight: 'bold',
                      fontSize: '15px'
                    }}
                  >
                    <span>SALDO PENDIENTE:</span>
                    <span>{formatoPeso(saldoPendiente)}</span>
                  </div>
                  {fechaVencimiento && (
                    <div
                      style={{
                        marginTop: '6px',
                        paddingTop: '6px',
                        borderTop: '1px dashed #FCA5A5',
                        fontSize: '12px',
                        fontWeight: 'bold',
                        color: '#991B1B'
                      }}
                    >
                      Fecha límite de pago: {fechaVencimiento}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div
              style={{
                textAlign: 'center',
                fontSize: '11px',
                color: '#64748B',
                marginTop: '14px'
              }}
            >
              ¡Gracias por su compra!
            </div>
          </div>
        </div>

        {/* BOTONES DE SALIDA FUERA DEL ÁREA DEL RECIBO */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={descargarImagenWhatsApp}
            className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow"
          >
            📲 Descargar Imagen para WhatsApp (PNG)
          </button>
          <button
            type="button"
            onClick={imprimirPDFLimpio}
            className="w-full py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-sm shadow"
          >
            🖨️ Imprimir / Guardar PDF Limpio
          </button>
          <button
            type="button"
            onClick={onCerrar}
            className="w-full py-2.5 px-4 rounded-xl bg-white text-slate-700 font-semibold text-sm"
          >
            Cerrar recibo
          </button>
        </div>
      </div>
    </div>
  )
}
