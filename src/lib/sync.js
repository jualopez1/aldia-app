import { supabase } from './supabase'

const claveLocal = (userId) => `aldia_data_${userId}`

export async function cargarDatosNegocio(userId) {
  let datosLocales = null
  try {
    const guardado = localStorage.getItem(claveLocal(userId))
    if (guardado) datosLocales = JSON.parse(guardado)
  } catch {
    datosLocales = null
  }

  if (!navigator.onLine) {
    return { datos: datosLocales, origen: 'local' }
  }

  try {
    const { data, error } = await supabase
      .from('negocio_datos')
      .select('datos, actualizado_en')
      .eq('user_id', userId)
      .maybeSingle()

    if (error || !data?.datos) {
      return { datos: datosLocales, origen: 'local' }
    }

    const fechaNube = new Date(data.actualizado_en || 0).getTime()
    const fechaLocal = new Date(datosLocales?.actualizado_en || 0).getTime()

    if (!datosLocales || fechaNube >= fechaLocal) {
      const combinado = { ...data.datos, actualizado_en: data.actualizado_en }
      localStorage.setItem(claveLocal(userId), JSON.stringify(combinado))
      return { datos: combinado, origen: 'nube' }
    }

    // Si los datos del celular son más recientes, los subimos a la nube
    await guardarDatosNegocio(userId, datosLocales)
    return { datos: datosLocales, origen: 'sincronizado' }
  } catch {
    return { datos: datosLocales, origen: 'local' }
  }
}

export async function guardarDatosNegocio(userId, datos) {
  const ahora = new Date().toISOString()
  const paquete = { ...datos, actualizado_en: ahora }

  try {
    localStorage.setItem(claveLocal(userId), JSON.stringify(paquete))
  } catch {
    // Si el almacenamiento local está lleno, continuamos intentando subir a la nube
  }

  if (!navigator.onLine) {
    return { sincronizado: false }
  }

  try {
    const { error } = await supabase.from('negocio_datos').upsert(
      {
        user_id: userId,
        datos: paquete,
        actualizado_en: ahora
      },
      { onConflict: 'user_id' }
    )
    return { sincronizado: !error }
  } catch {
    return { sincronizado: false }
  }
}
