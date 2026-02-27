#!/usr/bin/env node
/**
 * Creates a test wholesaler user and sets role. Uses service_role key.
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
  process.exit(1)
}

const supabase = createClient(url, serviceKey)

const TEST_EMAIL = 'wholesaler@jewelshift.com'
const TEST_PASSWORD = 'Test123!'

async function main() {
  const { data: existing } = await supabase.auth.admin.listUsers()
  const user = existing?.users?.find(u => u.email === TEST_EMAIL)

  if (user) {
    await supabase.auth.admin.updateUserById(user.id, { password: TEST_PASSWORD })
    console.log('Reset password for existing user.')
  } else {
    const { data: created, error } = await supabase.auth.admin.createUser({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
      email_confirm: true,
    })
    if (error) {
      console.error('Create user error:', error.message)
      process.exit(1)
    }
    console.log('Created user:', created.user?.email)
  }

  const { data: profiles } = await supabase.from('profiles').select('id').eq('email', TEST_EMAIL)
  if (profiles?.length) {
    await supabase.from('profiles').update({ role: 'wholesaler' }).eq('email', TEST_EMAIL)
    console.log('Updated role to wholesaler.')
  } else {
    const { data: users } = await supabase.auth.admin.listUsers()
    const u = users?.users?.find(x => x.email === TEST_EMAIL)
    if (u) {
      await supabase.from('profiles').insert({ id: u.id, email: TEST_EMAIL, role: 'wholesaler' })
      console.log('Inserted profile with role wholesaler.')
    }
  }

  console.log('\nUse these to log in at http://localhost:5174/login')
  console.log('Email:', TEST_EMAIL)
  console.log('Password:', TEST_PASSWORD)
}

main().catch(e => { console.error(e); process.exit(1) })
