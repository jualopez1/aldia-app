import { useState } from 'react'
import { Camera, Image as ImageIcon, X, Loader2, Sparkles } from 'lucide-react'

const MAX_FOTOS = 7

// Comprime y mejora automáticamente luz, contraste y color
const comprimirYMejorarFoto = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const max = 900
        const scale = Math.min(1, max / Math.max(img.width, img.height))
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        const ctx = canvas.getContext('2d')
        ctx.filter = 'brightness(1.06) contrast(1.08) saturate(1.06)'
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.84))
      }
      img.onerror = reject
      img.src = e.target.result
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })

// Aplica fondo sólido (blanco o gris estudio) sobre imagen sin fondo
const aplicarFondoSolido = (blobSinFondo, colorHex) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blobSinFondo)
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = colorHex
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', 0.88))
    }
    img.onerror = (err) => {
      URL.revokeObjectURL(url)
      reject(err)
    }
    img.src = url
  })

export default function GestorFotos({ fotos = [], onChange }) {
  const [procesando, setProcesando] = useState(false)
  const [quitandoFondoIdx, setQuitandoFondoIdx] = useState(null)
  const [fotoZoom, setFotoZoom] = useState(null)

  const manejarArchivos = async (e) => {
    const archivos = Array.from(e.target.files || [])
    if (!archivos.length) return

    const espacio = MAX_FOTOS - fotos.length
    if (espacio <= 0) return

    setProcesando(true)
    try {
      const seleccionados = archivos.slice(0, espacio)
      const nuevas = []
      for (const archivo of seleccionados) {
        const dataUrl = await comprimirYMejorarFoto(archivo)
        nuevas.push(dataUrl)
      }
      onChange([...fotos, ...nuevas])
    } catch {
      alert('No se pudo cargar una de las fotos. Intenta con otra imagen.')
    } finally {
      setProcesando(false)
      e.target.value = ''
    }
  }

  const cambiarFondo = async (idx, colorHex) => {
    if (quitandoFondoIdx !== null) return
    setQuitandoFondoIdx(idx)
    try {
      const { removeBackground } = await import('@imgly/background-removal')
      const blobSinFondo = await removeBackground(fotos[idx])
      const fotoFinal = await aplicarFondoSolido(blobSinFondo, colorHex)
      onChange(fotos.map((f, i) => (i === idx ? fotoFinal : f)))
    } catch {
      alert('No se pudo quitar el fondo en este dispositivo. Intenta con buena conexión a internet.')
    } finally {
      setQuitandoFondoIdx(null)
    }
  }

  const eliminarFoto = (idx) => {
    onChange(fotos.filter((_, i) => i !== idx))
  }

  const marcarPortada = (idx) => {
    if (idx === 0) return
    const copia = [...fotos]
    const [elegida] = copia.splice(idx, 1)
    onChange([elegida, ...copia])
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          Fotos del producto ({fotos.length}/{MAX_FOTOS})
        </span>
        {(procesando || quitandoFondoIdx !== null) && (
          <span className="inline-flex items-center gap-1 text-xs text-emerald-600 font-medium">
            <Loader2 size={14} className="animate-spin" />
            {quitandoFondoIdx !== null ? 'Mejorando fondo...' : 'Optimizando foto...'}
          </span>
        )}
      </div>

      {fotos.length < MAX_FOTOS && (
        <div className="grid grid-cols-2 gap-2">
          <label className="cursor-pointer flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-semibold text-xs hover:bg-emerald-100 transition">
            <Camera size={16} />
            Tomar foto
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={manejarArchivos}
              disabled={procesando}
            />
          </label>

          <label className="cursor-pointer flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs hover:bg-slate-200 dark:hover:bg-slate-700 transition">
            <ImageIcon size={16} />
            Subir de galería
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={manejarArchivos}
              disabled={procesando}
            />
          </label>
        </div>
      )}

      {fotos.length > 0 && (
        <div className="grid grid-cols-3 gap-2 pt-1">
          {fotos.map((src, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden flex flex-col"
            >
              <div className="relative aspect-square flex items-center justify-center bg-slate-100 dark:bg-slate-900">
                <img
                  src={src}
                  alt={`Foto ${idx + 1}`}
                  onClick={() => setFotoZoom(src)}
                  className="w-full h-full object-contain cursor-pointer"
                />
                {idx === 0 ? (
                  <span className="absolute bottom-1 left-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-600 text-white">
                    Portada
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => marcarPortada(idx)}
                    className="absolute bottom-1 left-1 text-[9px] font-semibold px-1.5 py-0.5 rounded bg-black/65 text-white"
                  >
                    Principal
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => eliminarFoto(idx)}
                  className="absolute top-1 right-1 p-0.5 rounded-full bg-red-600 text-white shadow"
                  title="Quitar foto"
                >
                  <X size={12} />
                </button>
              </div>

              {/* Botones de fondo estudio: Blanco o Gris */}
              <div className="grid grid-cols-2 border-t border-slate-200 dark:border-slate-700 text-[10px] font-bold">
                <button
                  type="button"
                  disabled={quitandoFondoIdx !== null}
                  onClick={() => cambiarFondo(idx, '#FFFFFF')}
                  className="py-1.5 bg-white text-slate-700 hover:bg-slate-50 border-r border-slate-200 inline-flex items-center justify-center gap-0.5 disabled:opacity-50"
                  title="Quitar fondo y dejar blanco"
                >
                  <Sparkles size={10} className="text-emerald-600" /> Blanco
                </button>
                <button
                  type="button"
                  disabled={quitandoFondoIdx !== null}
                  onClick={() => cambiarFondo(idx, '#E2E8F0')}
                  className="py-1.5 bg-slate-200 text-slate-800 hover:bg-slate-300 inline-flex items-center justify-center gap-0.5 disabled:opacity-50"
                  title="Quitar fondo y dejar gris estudio"
                >
                  <Sparkles size={10} className="text-slate-600" /> Gris
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {fotoZoom && (
        <div
          onClick={() => setFotoZoom(null)}
          className="fixed inset-0 z-[60] bg-black/95 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setFotoZoom(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/20 text-white"
          >
            <X size={24} />
          </button>
          <img
            src={fotoZoom}
            alt="Vista completa"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[85vh] object-contain rounded-xl"
          />
        </div>
      )}
    </div>
  )
}
