#!/usr/bin/env node
/**
 * Test wholesaler login: sign in + fetch profile, assert role.
 */
import { createClient } from '@supabase/supabase-js'
import { readFileSync, existsSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')

function loadEnv() {
  const path = join(root, '.env')
  if (!existsSync(path)) return {}
  const content = readFileSync(path, 'utf8')
  const out = {}
  for (const line of content.split('\n')) {
    const m = line.match(/^\s*([^#=]+)=(.*)$/)
    if (m) out[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, '')
  }
  return out
}

const env = loadEnv()
const url = env.VITE_SUPABASE_URL || process.env.VITE_SUPABASE_URL
const anonKey = env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
if (!url || !anonKey) {
  console.error('Missing .env: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY')
  process.exit(1)
}

const supabase = createClient(url, anonKey)
const EMAIL = 'wholesaler@jewelshift.com'
const PASSWORD = 'Test123!'

async function main() {
  console.log('Testing login as', EMAIL, '...')

  const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({ email: EMAIL, password: PASSWORD })
  if (authErr) {
    console.error('Login failed:', authErr.message)
    process.exit(1)
  }
  console.log('Auth OK')

  const { data: profile, error: profileErr } = await supabase.from('profiles').select('role').eq('id', authData.user.id).single()
  if (profileErr) {
    console.error('Profile fetch failed:', profileErr.message)
    process.exit(1)
  }
  if (profile?.role !== 'wholesaler') {
    console.error('Expected role wholesaler, got:', profile?.role)
    process.exit(1)
  }
  console.log('Profile OK, role:', profile.role)
  console.log('\nLogin test passed. Use at http://localhost:5174/login')
  console.log('Email:', EMAIL)
  console.log('Password:', PASSWORD)
}

main().catch(e => { console.error(e); process.exit(1) })
