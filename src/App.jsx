import { useEffect, useState } from 'react'
import { supabase, celularAEmail, pinAPassword } from './lib/supabase'
import { Sun, Moon, LogOut, Store, Phone, Lock, ShieldQuestion, CheckCircle2 } from 'lucide-react'

const PREGUNTAS = [
  '¿Cómo se llama tu mamá?',
  '¿Cuál es tu comida favorita?',
  '¿En qué ciudad naciste?',
  '¿Nombre de tu primera mascota?'
]

export default function App() {
  const [dark, setDark] = useState(() => localStorage.getItem('aldia_tema') === 'dark')
  const [session, setSession] = useState(null)
  const [negocio, setNegocio] = useState(null)
  const [cargando, setCargando] = useState(true)

  // Estados del formulario de acceso
  const [modo, setModo] = useState('login') // 'login' | 'registro'
  const [nombre, setNombre] = useState('')
  const [celular, setCelular] = useState('')
  const [pin, setPin] = useState('')
  const [pregunta, setPregunta] = useState(PREGUNTAS[0])
  const [respuesta, setRespuesta] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('aldia_tema', dark ? 'dark' : 'light')
  }, [dark])

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      if (session) cargarNegocio(session.user.id)
      else setCargando(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      if (session) cargarNegocio(session.user.id)
      else {
        setNegocio(null)
        setCargando(false)
      }
    })
    return () => subscription.unsubscribe()
  }, [])

  async function cargarNegocio(userId) {
    const { data } = await supabase.from('negocios').select('*').eq('id', userId).single()
    setNegocio(data)
    setCargando(false)
  }

  async function manejarAcceso(e) {
    e.preventDefault()
    setError('')
    const celLimpio = celular.replace(/\D/g, '')
    if (celLimpio.length < 7) return setError('Escribe un número de celular válido.')
    if (!/^\d{4}$/.test(pin)) return setError('El PIN debe tener exactamente 4 números.')

    setEnviando(true)
    const email = celularAEmail(celLimpio)
    const password = pinAPassword(pin)

    if (modo === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setError('Celular o PIN incorrectos. Revisa e intenta de nuevo.')
    } else {
      if (!nombre.trim()) { setEnviando(false); return setError('Escribe el nombre de tu negocio.') }
      if (!respuesta.trim()) { setEnviando(false); return setError('Escribe tu respuesta de seguridad.') }

      const { data, error: signUpError } = await supabase.auth.signUp({ email, password })
      if (signUpError) {
        setError('Este número ya está registrado o hubo un problema.')
      } else if (data.user) {
        const slugBase = nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')
        const slug = `${slugBase}-${celLimpio.slice(-4)}`
        const { error: dbError } = await supabase.from('negocios').insert({
          id: data.user.id,
          nombre: nombre.trim(),
          slug,
          celular: celLimpio,
          whatsapp: celLimpio,
          pregunta_seguridad: pregunta,
          respuesta_seguridad: respuesta.trim().toLowerCase()
        })
        if (dbError) setError('Error guardando tu negocio: ' + dbError.message)
      }
    }
    setEnviando(false)
  }

  if (cargando) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <p className="text-lg font-semibold text-emerald-600 animate-pulse">Cargando AlDía...</p>
      </div>
    )
  }

  // PANTALLA DE INICIO (YA CONECTADO)
  if (session && negocio) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 max-w-md mx-auto">
        <header className="flex items-center justify-between py-3 mb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{negocio.nombre}</h1>
            <p className="text-xs text-slate-500">Cel: {negocio.celular}</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setDark(!dark)} className="p-2.5 rounded-xl bg-slate-200 dark:bg-slate-800">
              {dark ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5 text-slate-700" />}
            </button>
            <button onClick={() => supabase.auth.signOut()} className="p-2.5 rounded-xl bg-rose-100 dark:bg-rose-900/40 text-rose-600">
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </header>

        <div className="p-6 rounded-2xl bg-emerald-600 text-white shadow-lg text-center space-y-2">
          <CheckCircle2 className="w-12 h-12 mx-auto" />
          <h2 className="text-2xl font-bold">¡Conectado a Supabase!</h2>
          <p className="text-emerald-100 text-sm">
            Tu negocio ya está guardado en la base de datos. Listo para construir Inventario, Ventas y Cartera.
          </p>
        </div>
      </div>
    )
  }

  // PANTALLA DE LOGIN / REGISTRO
  return (
    <div className="min-h-screen flex flex-col justify-center p-5 max-w-md mx-auto">
      <div className="flex justify-between items-center mb-6">
        <span className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">AlDía</span>
        <button onClick={() => setDark(!dark)} className="p-2.5 rounded-xl bg-slate-200 dark:bg-slate-800">
          {dark ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5 text-slate-700" />}
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800">
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl mb-6">
          <button type="button" onClick={() => { setModo('login'); setError('') }}
            className={`py-2.5 rounded-xl font-bold text-sm transition ${modo === 'login' ? 'bg-emerald-600 text-white shadow' : 'text-slate-600 dark:text-slate-300'}`}>
            Entrar
          </button>
          <button type="button" onClick={() => { setModo('registro'); setError('') }}
            className={`py-2.5 rounded-xl font-bold text-sm transition ${modo === 'registro' ? 'bg-emerald-600 text-white shadow' : 'text-slate-600 dark:text-slate-300'}`}>
            Crear cuenta
          </button>
        </div>

        <form onSubmit={manejarAcceso} className="space-y-4">
          {modo === 'registro' && (
            <div>
              <label className="block text-sm font-semibold mb-1">Nombre de tu negocio</label>
              <div className="relative">
                <Store className="w-5 h-5 absolute left-3.5 top-3.5 text-slate-400" />
                <input type="text" placeholder="Ej: Sábanas Elena" value={nombre} onChange={(e) => setNombre(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-base" />
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold mb-1">Número de celular</label>
            <div className="relative">
              <Phone className="w-5 h-5 absolute left-3.5 top-3.5 text-slate-400" />
              <input type="tel" inputMode="numeric" placeholder="Ej: 3101234567" value={celular} onChange={(e) => setCelular(e.target.value)}
                className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-base" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold mb-1">PIN de 4 números</label>
            <div className="relative">
              <Lock className="w-5 h-5 absolute left-3.5 top-3.5 text-slate-400" />
              <input type="password" inputMode="numeric" maxLength={4} placeholder="••••" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-xl tracking-widest" />
            </div>
          </div>

          {modo === 'registro' && (
            <>
              <div>
                <label className="block text-sm font-semibold mb-1">Pregunta por si olvidas tu PIN</label>
                <div className="relative">
                  <ShieldQuestion className="w-5 h-5 absolute left-3.5 top-3.5 text-slate-400" />
                  <select value={pregunta} onChange={(e) => setPregunta(e.target.value)}
                    className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
                    {PREGUNTAS.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1">Tu respuesta</label>
                <input type="text" placeholder="Ej: María" value={respuesta} onChange={(e) => setRespuesta(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-base" />
              </div>
            </>
          )}

          {error && <p className="text-sm font-medium text-rose-600 bg-rose-50 dark:bg-rose-950/50 p-3 rounded-xl">{error}</p>}

          <button type="submit" disabled={enviando}
            className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-lg shadow-md disabled:opacity-50">
            {enviando ? 'Un momento...' : modo === 'login' ? 'Entrar a mi negocio' : 'Crear mi negocio'}
          </button>
        </form>
      </div>
    </div>
  )
}
