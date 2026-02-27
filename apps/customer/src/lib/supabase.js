import { createClient } from '@supabase/supabase-js'
import { getSelectedRetailerId } from './retailerStore'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env')
}

export const supabase = createClient(url, anonKey)

// Dynamic: reads from localStorage (set when customer picks a store)
export const RETAILER_ID = getSelectedRetailerId() || import.meta.env.VITE_RETAILER_ID || null
