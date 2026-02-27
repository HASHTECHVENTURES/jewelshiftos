import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export default function RetailersPage() {
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  useEffect(() => {
    load()
  }, [])

  useEffect(() => {
    const channel = supabase.channel('admin-retailers-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => load())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [])

  async function load() {
    const { data: users } = await supabase.from('profiles').select('id, email, name, company, phone, city, created_at').eq('role', 'retailer').order('company')
    const ids = (users || []).map((u) => u.id)
    const { data: ordersB2B } = await supabase.from('orders').select('user_id, total_amount').in('user_id', ids)
    const { data: ordersB2C } = await supabase.from('orders').select('retailer_id, total_amount').not('retailer_id', 'is', null).in('retailer_id', ids)
    const orderCountB2B = {}
    const orderTotalB2B = {}
    ;(ordersB2B || []).forEach((o) => {
      orderCountB2B[o.user_id] = (orderCountB2B[o.user_id] || 0) + 1
      orderTotalB2B[o.user_id] = (orderTotalB2B[o.user_id] || 0) + (Number(o.total_amount) || 0)
    })
    const orderCountB2C = {}
    const orderTotalB2C = {}
    ;(ordersB2C || []).forEach((o) => {
      orderCountB2C[o.retailer_id] = (orderCountB2C[o.retailer_id] || 0) + 1
      orderTotalB2C[o.retailer_id] = (orderTotalB2C[o.retailer_id] || 0) + (Number(o.total_amount) || 0)
    })
    setList((users || []).map((u) => ({
      ...u,
      order_count_b2b: orderCountB2B[u.id] || 0,
      total_value_b2b: orderTotalB2B[u.id] || 0,
      order_count_b2c: orderCountB2C[u.id] || 0,
      total_value_b2c: orderTotalB2C[u.id] || 0,
      order_count: (orderCountB2B[u.id] || 0) + (orderCountB2C[u.id] || 0),
      total_value: (orderTotalB2B[u.id] || 0) + (orderTotalB2C[u.id] || 0),
    })))
    setLoading(false)
  }

  function filteredList() {
    if (!search.trim()) return list
    const s = search.toLowerCase()
    return list.filter((u) => [u.email, u.name, u.company].some((v) => (v || '').toLowerCase().includes(s)))
  }

  function exportCSV() {
    const data = filteredList()
    const headers = ['Store / Company', 'Name', 'Email', 'Orders (B2B)', 'Orders (B2C)', 'Total B2B', 'Total B2C', 'Created']
    const rows = data.map((u) => [u.company ?? '', u.name ?? '', u.email, u.order_count_b2b, u.order_count_b2c, u.total_value_b2b, u.total_value_b2c, u.created_at ?? ''])
    const csv = [headers.join(','), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `retailers-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const data = filteredList()

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-semibold text-slate-800">Retailers</h2>
        <div className="flex items-center gap-2">
          <input type="text" placeholder="Search name, company, email..." value={search} onChange={(e) => setSearch(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm w-56" />
          <button onClick={exportCSV} className="px-3 py-1.5 bg-slate-200 text-slate-700 rounded text-sm hover:bg-slate-300">Export CSV</button>
        </div>
      </div>
      {loading ? (
        <div className="bg-white rounded-lg shadow border border-slate-200 p-8">
          <div className="h-6 w-48 bg-slate-200 animate-pulse rounded mb-4" />
          <div className="space-y-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 bg-slate-100 animate-pulse rounded" />
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Store / Company</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Contact</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Email</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">B2B orders</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">B2C orders</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Total value</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Created</th>
              </tr>
            </thead>
            <tbody>
              {data.map((u) => (
                <tr key={u.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-2 font-medium text-slate-800">{u.company || '—'}</td>
                  <td className="px-4 py-2 text-slate-700">{u.name || '—'}</td>
                  <td className="px-4 py-2 text-slate-700">{u.email}</td>
                  <td className="px-4 py-2 text-slate-600">{u.order_count_b2b}</td>
                  <td className="px-4 py-2 text-slate-600">{u.order_count_b2c}</td>
                  <td className="px-4 py-2 text-slate-700">₹{Number(u.total_value).toLocaleString('en-IN')}</td>
                  <td className="px-4 py-2 text-slate-500">{u.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.length === 0 && <p className="p-4 text-slate-500">{list.length === 0 ? 'No retailers yet.' : 'No retailers match search.'}</p>}
        </div>
      )}
    </div>
  )
}
