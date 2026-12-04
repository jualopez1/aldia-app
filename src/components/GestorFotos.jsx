import { useState } from 'react'
import { Upload, Sparkles, X, Loader2 } from 'lucide-react'

const MAX_FOTOS = 7

const comprimirArchivo = (archivo, formato = 'image/jpeg') =>
  new Promise((resolve) => {
    const lector = new FileReader()
    lector.onload = (e) => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const maxLado = 500
        const escala = Math.min(1, maxLado / Math.max(img.width, img.height))
        canvas.width = Math.round(img.width * escala)
        canvas.height = Math.round(img.height * escala)
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL(formato, 0.75))
      }
      img.src = e.target.result
    }
    lector.readAsDataURL(archivo)
  })

const blobADataUrl = (blob) =>
  new Promise((resolve) => {
    const lector = new FileReader()
    lector.onloadend = () => resolve(lector.result)
    lector.readAsDataURL(blob)
  })

export default function GestorFotos({ fotos = [], onChange }) {
  const [procesandoIndice, setProcesandoIndice] = useState(null)
  const [mensajeError, setMensajeError] = useState('')

  const manejarSubida = async (e) => {
    setMensajeError('')
    const archivos = Array.from(e.target.files || [])
    if (!archivos.length) return

    const espacioDisponible = MAX_FOTOS - fotos.length
    if (espacioDisponible <= 0) {
      setMensajeError(`Solo puedes subir máximo ${MAX_FOTOS} fotos por producto.`)
      return
    }

    const seleccionados = archivos.slice(0, espacioDisponible)
    const nuevas = []
    for (const archivo of seleccionados) {
      const comprimida = await comprimirArchivo(archivo, 'image/jpeg')
      nuevas.push(comprimida)
    }

    onChange([...fotos, ...nuevas])
    e.target.value = ''
  }

  const eliminarFoto = (indice) => {
    onChange(fotos.filter((_, i) => i !== indice))
  }

  const quitarFondoFoto = async (indice) => {
    setMensajeError('')
    setProcesandoIndice(indice)
    try {
      // Carga el quitador de fondo directamente en el navegador sin romper la compilación
      const importarRemoto = new Function('url', 'return import(url)')
      const modulo = await importarRemoto('https://esm.sh/@imgly/background-removal@1.4.5')
      const removeBackground = modulo.removeBackground || modulo.default

      const respuesta = await fetch(fotos[indice])
      const blobOriginal = await respuesta.blob()
      const blobSinFondo = await removeBackground(blobOriginal)
      const imagenLimpia = await blobADataUrl(blobSinFondo)

      const actualizadas = fotos.map((f, i) => (i === indice ? imagenLimpia : f))
      onChange(actualizadas)
    } catch {
      setMensajeError(
        'No se pudo quitar el fondo en este momento. Verifica tu conexión a internet e intenta de nuevo.'
      )
    } finally {
      setProcesandoIndice(null)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">
          Fotos del producto ({fotos.length}/{MAX_FOTOS})
        </span>
        {fotos.length < MAX_FOTOS && (
          <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold hover:bg-slate-200 dark:hover:bg-slate-700">
            <Upload size={16} />
            Agregar fotos
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={manejarSubida}
            />
          </label>
        )}
      </div>

      {mensajeError && (
        <p className="text-xs text-red-600 bg-red-50 dark:bg-red-950/40 p-2 rounded-lg">
          {mensajeError}
        </p>
      )}

      {fotos.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {fotos.map((foto, indice) => (
            <div
              key={indice}
              className="relative rounded-xl border border-slate-200 dark:border-slate-700 p-1.5 bg-slate-50 dark:bg-slate-800/50 space-y-1.5"
            >
              <div className="relative">
                <img
                  src={foto}
                  alt={`Foto ${indice + 1}`}
                  className="w-full h-24 object-contain rounded-lg bg-white"
                />
                {indice === 0 && (
                  <span className="absolute top-1 left-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-600 text-white">
                    Principal
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => eliminarFoto(indice)}
                  className="absolute top-1 right-1 p-1 rounded-full bg-red-600 text-white"
                  title="Eliminar foto"
                >
                  <X size={12} />
                </button>
              </div>

              <button
                type="button"
                disabled={procesandoIndice !== null}
                onClick={() => quitarFondoFoto(indice)}
                className="w-full py-1 px-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
              >
                {procesandoIndice === indice ? (
                  <>
                    <Loader2 size={12} className="animate-spin" />
                    Limpiando...
                  </>
                ) : (
                  <>
                    <Sparkles size={12} />
                    Quitar fondo
                  </>
                )}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
