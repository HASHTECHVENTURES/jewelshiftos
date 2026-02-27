#!/usr/bin/env node
/**
 * Applies migration 003 (wholesaler demo tables) to Supabase via Management API.
 * Requires SUPABASE_ACCESS_TOKEN in .env and VITE_SUPABASE_URL.
 */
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
const token = process.env.SUPABASE_ACCESS_TOKEN || env.SUPABASE_ACCESS_TOKEN
const url = process.env.VITE_SUPABASE_URL || env.VITE_SUPABASE_URL
const projectRef = url ? url.replace(/^https:\/\//, '').split('.')[0] : null

if (!token) {
  console.error('Missing SUPABASE_ACCESS_TOKEN. Add it to .env (from https://supabase.com/dashboard/account/tokens)')
  process.exit(1)
}
if (!projectRef) {
  console.error('Missing VITE_SUPABASE_URL in .env')
  process.exit(1)
}

const migrationPath = join(root, 'supabase', 'migrations', '003_wholesaler_demo_tables.sql')
const sql = readFileSync(migrationPath, 'utf8')

const apiUrl = `https://api.supabase.com/v1/projects/${projectRef}/database/query`
console.log('Applying migration 003 (wholesaler demo tables) to project', projectRef, '...')

const res = await fetch(apiUrl, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  },
  body: JSON.stringify({ query: sql }),
})

if (!res.ok) {
  const text = await res.text()
  console.error('API error', res.status, text)
  process.exit(1)
}

const data = await res.json()
if (data.error) {
  console.error('Error:', data.error)
  process.exit(1)
}
console.log('Done. Wholesaler app now has Clients, Pricing, Offers, Settlements, and invoice support.')
