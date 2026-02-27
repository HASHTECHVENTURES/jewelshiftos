import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../context/ToastContext'

export default function GoldRatePage() {
  const { showToast } = useToast()
  const [rates, setRates] = useState({ rate_24k: '', rate_22k: '', rate_18k: '', rate_14k: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [history, setHistory] = useState([])
  const [profileMap, setProfileMap] = useState({})

  useEffect(() => {
    load()
  }, [])

  // Realtime: refresh when gold rate changes (e.g. from another tab)
  useEffect(() => {
    const channel = supabase.channel('admin-gold-rate-live').on('postgres_changes', { event: '*', schema: 'public', table: 'gold_rate' }, () => load()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [])

  async function load() {
    const { data: gold } = await supabase.from('gold_rate').select('*').order('updated_at', { ascending: false }).limit(1).single()
    if (gold) {
      setRates({
        rate_24k: String(gold.rate_24k || gold.rate_per_gm || ''),
        rate_22k: String(gold.rate_22k || ''),
        rate_18k: String(gold.rate_18k || ''),
        rate_14k: String(gold.rate_14k || ''),
      })
    }
    const { data: hist } = await supabase.from('gold_rate_history').select('*').order('created_at', { ascending: false }).limit(50)
    setHistory(hist || [])
    const ids = [...new Set((hist || []).map((h) => h.updated_by).filter(Boolean))]
    if (ids.length > 0) {
      const { data: profs } = await supabase.from('profiles').select('id, email').in('id', ids)
      setProfileMap(Object.fromEntries((profs || []).map((p) => [p.id, p.email])))
    }
    setLoading(false)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    const payload = {
      rate_per_gm: parseFloat(rates.rate_24k) || 0,
      rate_24k: parseFloat(rates.rate_24k) || 0,
      rate_22k: parseFloat(rates.rate_22k) || 0,
      rate_18k: parseFloat(rates.rate_18k) || 0,
      rate_14k: parseFloat(rates.rate_14k) || 0,
      updated_by: user?.id,
      updated_at: new Date().toISOString(),
      effective_date: new Date().toISOString().slice(0, 10),
    }
    const { error } = await supabase.from('gold_rate').insert(payload)
    if (error) {
      showToast('Error: ' + error.message, 'error')
    } else {
      const { logActivity } = await import('../lib/activityLog')
      logActivity('Gold rates updated', 'gold_rate', null, payload).catch(() => {})
      showToast('Gold rates updated successfully', 'success')
      load()
    }
    setSaving(false)
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-7 w-32 bg-slate-200 animate-pulse rounded" />
        <div className="bg-white rounded-lg shadow border border-slate-200 p-6 max-w-xl space-y-4">
          <div className="grid grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="space-y-2">
                <div className="h-4 w-16 bg-slate-200 animate-pulse rounded" />
                <div className="h-10 bg-slate-200 animate-pulse rounded-lg" />
              </div>
            ))}
          </div>
          <div className="h-10 w-28 bg-slate-200 animate-pulse rounded-lg" />
        </div>
        <div className="bg-white rounded-lg shadow border border-slate-200 p-4">
          <div className="h-5 w-20 bg-slate-200 animate-pulse rounded mb-4" />
          <div className="space-y-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-10 bg-slate-100 animate-pulse rounded" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-slate-800">Gold rates</h2>
      <div className="bg-white rounded-lg shadow border border-slate-200 p-6 max-w-xl">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">24K (₹/g)</label>
              <input type="number" step="0.01" min="0" value={rates.rate_24k} onChange={(e) => setRates((r) => ({ ...r, rate_24k: e.target.value }))} required className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">22K (₹/g)</label>
              <input type="number" step="0.01" min="0" value={rates.rate_22k} onChange={(e) => setRates((r) => ({ ...r, rate_22k: e.target.value }))} required className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">18K (₹/g)</label>
              <input type="number" step="0.01" min="0" value={rates.rate_18k} onChange={(e) => setRates((r) => ({ ...r, rate_18k: e.target.value }))} required className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">14K (₹/g)</label>
              <input type="number" step="0.01" min="0" value={rates.rate_14k} onChange={(e) => setRates((r) => ({ ...r, rate_14k: e.target.value }))} required className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500" />
            </div>
          </div>
          <p className="text-xs text-slate-500">Updating rates will create a new entry and trigger the history log.</p>
          <button type="submit" disabled={saving} className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50">
            {saving ? 'Saving...' : 'Update rates'}
          </button>
        </form>
      </div>
      <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
        <h3 className="px-4 py-3 border-b border-slate-200 font-medium text-slate-800">History</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="text-left px-4 py-2 font-medium text-slate-700">24K</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">22K</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">18K</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">14K</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Updated by</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Date</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id} className="border-t border-slate-100">
                  <td className="px-4 py-2 text-slate-800">₹{Number(h.rate_24k || h.rate_per_gm || 0).toLocaleString('en-IN')}</td>
                  <td className="px-4 py-2 text-slate-800">{h.rate_22k ? `₹${Number(h.rate_22k).toLocaleString('en-IN')}` : '—'}</td>
                  <td className="px-4 py-2 text-slate-800">{h.rate_18k ? `₹${Number(h.rate_18k).toLocaleString('en-IN')}` : '—'}</td>
                  <td className="px-4 py-2 text-slate-800">{h.rate_14k ? `₹${Number(h.rate_14k).toLocaleString('en-IN')}` : '—'}</td>
                  <td className="px-4 py-2 text-slate-700">{h.updated_by ? (profileMap[h.updated_by] || h.updated_by.slice(0, 8)) : 'System'}</td>
                  <td className="px-4 py-2 text-slate-500">{h.created_at ? new Date(h.created_at).toLocaleString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {history.length === 0 && <p className="p-4 text-slate-500">No history yet.</p>}
      </div>
    </div>
  )
}
