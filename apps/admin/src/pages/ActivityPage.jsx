import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export default function ActivityPage() {
  const [log, setLog] = useState([])
  const [goldHistory, setGoldHistory] = useState([])
  const [emails, setEmails] = useState({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    load()
  }, [])

  useEffect(() => {
    const channel = supabase.channel('admin-activity-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gold_rate' }, () => load())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [])

  async function load() {
    const { data: logData } = await supabase.from('admin_activity_log').select('*').order('created_at', { ascending: false }).limit(100)
    const { data: goldData } = await supabase.from('gold_rate_history').select('rate_per_gm, updated_by, created_at').order('created_at', { ascending: false }).limit(30)
    setLog(logData || [])
    setGoldHistory(goldData || [])
    const ids = [...new Set([...(logData || []).map((l) => l.done_by), ...(goldData || []).map((g) => g.updated_by)].filter(Boolean))]
    const { data: profs } = await supabase.from('profiles').select('id, email').in('id', ids)
    setEmails(Object.fromEntries((profs || []).map((p) => [p.id, p.email])))
    setLoading(false)
  }

  const combined = [
    ...log.map((l) => ({ type: 'log', ...l })),
    ...goldHistory.map((g) => ({ type: 'gold', action: `Gold rate set to ₹${Number(g.rate_per_gm).toLocaleString('en-IN')}/gm`, entity_type: 'gold_rate', done_by: g.updated_by, created_at: g.created_at })),
  ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 80)

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-7 w-40 bg-slate-200 animate-pulse rounded" />
        <div className="h-4 w-96 bg-slate-200 animate-pulse rounded" />
        <div className="bg-white rounded-lg shadow border border-slate-200 p-8">
          <div className="space-y-2">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div key={i} className="h-10 bg-slate-100 animate-pulse rounded" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-slate-800">Activity log</h2>
      <p className="text-sm text-slate-500">Recent admin actions and gold rate changes.</p>
      <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="text-left px-4 py-2 font-medium text-slate-700">Time</th>
              <th className="text-left px-4 py-2 font-medium text-slate-700">Action</th>
              <th className="text-left px-4 py-2 font-medium text-slate-700">Entity</th>
              <th className="text-left px-4 py-2 font-medium text-slate-700">By</th>
            </tr>
          </thead>
          <tbody>
            {combined.map((row, i) => (
              <tr key={row.type === 'log' ? row.id : `gold-${i}`} className="border-t border-slate-100">
                <td className="px-4 py-2 text-slate-500">{row.created_at ? new Date(row.created_at).toLocaleString() : '—'}</td>
                <td className="px-4 py-2 text-slate-800">{row.action}</td>
                <td className="px-4 py-2 text-slate-600">{row.entity_type}{row.entity_id ? ` · ${String(row.entity_id).slice(0, 8)}…` : ''}</td>
                <td className="px-4 py-2 text-slate-600">{row.done_by ? (emails[row.done_by] || row.done_by) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {combined.length === 0 && <p className="p-4 text-slate-500">No activity yet.</p>}
      </div>
    </div>
  )
}
