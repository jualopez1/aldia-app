import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Convierte celular + PIN de 4 dígitos al formato interno de Supabase Auth
export const celularAEmail = (celular) => `${celular.replace(/\D/g, '')}@aldia.app`
export const pinAPassword = (pin) => `${pin.trim()}aldia`
