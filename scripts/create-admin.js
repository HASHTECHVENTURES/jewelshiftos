#!/usr/bin/env node
/**
 * Creates admin user: admin@gmail.com / admin123
 * Requires SUPABASE_SERVICE_ROLE_KEY in .env (Supabase Dashboard → Project Settings → API)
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
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !serviceKey) {
  console.error('Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env')
  console.error('Get service role key from: Supabase Dashboard → Project Settings → API')
  process.exit(1)
}

const supabase = createClient(url, serviceKey)

const ADMIN_EMAIL = 'admin@gmail.com'
const ADMIN_PASSWORD = 'admin123'

async function main() {
  const { data: existing } = await supabase.auth.admin.listUsers()
  const user = existing?.users?.find((u) => u.email === ADMIN_EMAIL)

  if (user) {
    await supabase.auth.admin.updateUserById(user.id, { password: ADMIN_PASSWORD })
    console.log('User already exists. Password reset to admin123.')
  } else {
    const { data: created, error } = await supabase.auth.admin.createUser({
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
      email_confirm: true,
    })
    if (error) {
      console.error('Create user error:', error.message)
      process.exit(1)
    }
    console.log('Created user:', created.user?.email)
  }

  const { data: profiles } = await supabase.from('profiles').select('id').eq('email', ADMIN_EMAIL)
  if (profiles?.length) {
    await supabase.from('profiles').update({ role: 'admin' }).eq('email', ADMIN_EMAIL)
    console.log('Updated role to admin.')
  } else {
    const { data: users } = await supabase.auth.admin.listUsers()
    const u = users?.users?.find((x) => x.email === ADMIN_EMAIL)
    if (u) {
      await supabase.from('profiles').insert({ id: u.id, email: ADMIN_EMAIL, role: 'admin' })
      console.log('Inserted profile with role admin.')
    }
  }

  console.log('\nAdmin login (http://localhost:5173/login):')
  console.log('Email:', ADMIN_EMAIL)
  console.log('Password:', ADMIN_PASSWORD)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
