import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://gkxqwxkpwadofppkkawz.supabase.co'
const supabaseAnonKey = 'sb_publishable_AnLOBrZ5ZpfBQ9zqjIgVYw_wj6S9JPl'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

export const celularAEmail = (celular) => {
  const soloNumeros = String(celular).replace(/\D/g, '')
  return `${soloNumeros}@aldia.app`
}

export const pinAPassword = (pin) => {
  return `aldia_${String(pin).trim()}`
}
