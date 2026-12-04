import { useState } from 'react'
import { CheckCircle2, Share2, Trash2, ClipboardList, Plus } from 'lucide-react'

export default function Prestamos({ prestamos = [], onChange, nombreNegocio }) {
  const [persona, setPersona] = useState('')
  const [telefono, setTelefono] = useState('')
  const [objeto, setObjeto] = useState('')
  const [cantidad, setCantidad] = useState('1')
  const [nota, setNota] = useState('')

  const agregarPrestamo = (e) => {
    e.preventDefault()
    if (!persona.trim() || !objeto.trim()) return

    const nuevo = {
      id: Date.now().toString(),
      persona: persona.trim(),
      telefono: telefono.trim(),
      objeto: objeto.trim(),
      cantidad: Number(cantidad) || 1,
      nota: nota.trim(),
      fecha: new Date().toISOString(),
      devuelto: false,
      fechaDevolucion: null
    }

    onChange([nuevo, ...prestamos])
    setPersona('')
    setTelefono('')
    setObjeto('')
    setCantidad('1')
    setNota('')
  }

  const marcarDevuelto = (id) => {
    onChange(
      prestamos.map((p) =>
        p.id === id
          ? { ...p, devuelto: !p.devuelto, fechaDevolucion: !p.devuelto ? new Date().toISOString() : null }
          : p
      )
    )
  }

  const eliminarPrestamo = (id) => {
    onChange(prestamos.filter((p) => p.id !== id))
  }

  const recordarWhatsapp = (p) => {
    const texto = `Hola ${p.persona}, te saluda *${nombreNegocio || 'Mi Negocio'}*. Te escribo para recordarte el préstamo de *${p.cantidad}x ${p.objeto}* del día ${new Date(
      p.fecha
    ).toLocaleDateString('es-CO')}. ¡Muchas gracias!`
    const tel = p.telefono ? p.telefono.replace(/\D/g, '') : ''
    const url = tel
      ? `https://wa.me/57${tel}?text=${encodeURIComponent(texto)}`
      : `https://wa.me/?text=${encodeURIComponent(texto)}`
    window.open(url, '_blank')
  }

  const pendientes = prestamos.filter((p) => !p.devuelto)
  const devueltos = prestamos.filter((p) => p.devuelto)

  return (
    <div className="space-y-4">
      <div className="bg-indigo-600 text-white rounded-2xl p-4">
        <p className="text-sm opacity-90">Objetos prestados sin devolver</p>
        <p className="text-3xl font-bold">{pendientes.length}</p>
      </div>

      <form
        onSubmit={agregarPrestamo}
        className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-3"
      >
        <h2 className="font-bold flex items-center gap-2">
          <Plus size={18} className="text-emerald-600" />
          Anotar nuevo préstamo
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            required
            value={persona}
            onChange={(e) => setPersona(e.target.value)}
            placeholder="¿A quién se le prestó? *"
            className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
          />
          <input
            type="tel"
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            placeholder="Celular / WhatsApp (opcional)"
            className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
          />
          <input
            required
            value={objeto}
            onChange={(e) => setObjeto(e.target.value)}
            placeholder="¿Qué se prestó? (ej. Tablón, Sillas) *"
            className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
          />
          <input
            type="number"
            min="1"
            value={cantidad}
            onChange={(e) => setCantidad(e.target.value)}
            placeholder="Cantidad"
            className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
          />
        </div>
        <input
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          placeholder="Nota opcional (ej. Lo devuelve el domingo)"
          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
        />
        <button className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm">
          Guardar préstamo
        </button>
      </form>

      {prestamos.length === 0 ? (
        <div className="text-center py-10 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-500">
          <ClipboardList size={36} className="mx-auto mb-2 opacity-50" />
          No tienes préstamos anotados.
        </div>
      ) : (
        <div className="space-y-3">
          {pendientes.map((p) => (
            <div
              key={p.id}
              className="bg-white dark:bg-slate-900 rounded-2xl p-4 border-l-4 border-amber-500 border-y border-r border-slate-200 dark:border-slate-800 space-y-2"
            >
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-bold text-base">{p.persona}</h3>
                  <p className="text-sm font-medium text-emerald-600">
                    {p.cantidad}x {p.objeto}
                  </p>
                  <p className="text-xs text-slate-500">
                    Prestado el {new Date(p.fecha).toLocaleDateString('es-CO')}
                    {p.nota ? ` • ${p.nota}` : ''}
                  </p>
                </div>
                <span className="text-xs font-bold px-2 py-1 rounded-full bg-amber-100 text-amber-800">
                  Pendiente
                </span>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  onClick={() => marcarDevuelto(p.id)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <CheckCircle2 size={14} /> Marcar devuelto
                </button>
                <button
                  onClick={() => recordarWhatsapp(p)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Share2 size={14} /> Recordar por WhatsApp
                </button>
                <button
                  onClick={() => eliminarPrestamo(p.id)}
                  className="p-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 ml-auto"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}

          {devueltos.length > 0 && (
            <div className="space-y-2 pt-2">
              <h3 className="text-xs font-bold uppercase text-slate-500">Ya devueltos</h3>
              {devueltos.map((p) => (
                <div
                  key={p.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 flex justify-between items-center opacity-75"
                >
                  <div>
                    <p className="font-semibold text-sm line-through">{p.persona}</p>
                    <p className="text-xs text-slate-500">
                      {p.cantidad}x {p.objeto} • Devuelto
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => marcarDevuelto(p.id)}
                      className="text-xs text-indigo-600 font-semibold"
                    >
                      Deshacer
                    </button>
                    <button
                      onClick={() => eliminarPrestamo(p.id)}
                      className="text-red-500"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
