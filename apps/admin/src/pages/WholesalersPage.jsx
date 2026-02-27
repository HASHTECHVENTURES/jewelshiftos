import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export default function WholesalersPage() {
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  useEffect(() => {
    load()
  }, [])

  useEffect(() => {
    const channel = supabase.channel('admin-wholesalers-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => load())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [])

  function filteredList() {
    if (!search.trim()) return list
    const s = search.toLowerCase()
    return list.filter((u) => [u.email, u.name, u.company].some((v) => (v || '').toLowerCase().includes(s)))
  }

  async function load() {
    const { data: users } = await supabase.from('profiles').select('id, email, name, company, phone, city, created_at').eq('role', 'wholesaler').order('company')
    const ids = (users || []).map((u) => u.id)
    const { data: products } = await supabase.from('products').select('wholesaler_id').in('wholesaler_id', ids)
    const { data: orderItems } = await supabase.from('order_items').select('order_id, product_id')
    const productIds = [...new Set((orderItems || []).map((i) => i.product_id))]
    const { data: prods } = await supabase.from('products').select('id, wholesaler_id').in('id', productIds)
    const prodToWholesaler = Object.fromEntries((prods || []).map((p) => [p.id, p.wholesaler_id]))
    const ordersByWholesaler = {}
    ;(orderItems || []).forEach((oi) => {
      const wid = prodToWholesaler[oi.product_id]
      if (wid) { if (!ordersByWholesaler[wid]) ordersByWholesaler[wid] = new Set(); ordersByWholesaler[wid].add(oi.order_id) }
    })
    const orderCountByWholesaler = {}
    Object.entries(ordersByWholesaler).forEach(([wid, set]) => { orderCountByWholesaler[wid] = set.size })
    const productCount = {}
    ;(products || []).forEach((p) => { productCount[p.wholesaler_id] = (productCount[p.wholesaler_id] || 0) + 1 })
    setList((users || []).map((u) => ({ ...u, product_count: productCount[u.id] || 0, order_count: orderCountByWholesaler[u.id] || 0 })))
    setLoading(false)
  }

  function exportCSV() {
    const data = filteredList()
    const headers = ['Company', 'Name', 'Email', 'Phone', 'City', 'Products', 'Orders', 'Created']
    const rows = data.map((u) => [u.company ?? '', u.name ?? '', u.email, u.phone ?? '', u.city ?? '', u.product_count, u.order_count, u.created_at ?? ''])
    const csv = [headers.join(','), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `wholesalers-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const data = filteredList()

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-semibold text-slate-800">Wholesalers</h2>
        <div className="flex items-center gap-2">
          <input type="text" placeholder="Search company, name, email..." value={search} onChange={(e) => setSearch(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm w-56" />
          <button onClick={exportCSV} className="px-3 py-1.5 bg-slate-200 text-slate-700 rounded text-sm hover:bg-slate-300">Export CSV</button>
        </div>
      </div>
      {loading ? (
        <div className="bg-white rounded-lg shadow border border-slate-200 p-8">
          <div className="h-6 w-40 bg-slate-200 animate-pulse rounded mb-4" />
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
                <th className="text-left px-4 py-2 font-medium text-slate-700">Company</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Contact</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Email</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Products</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Orders</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Created</th>
              </tr>
            </thead>
            <tbody>
              {data.map((u) => (
                <tr key={u.id} className="border-t border-slate-100">
                  <td className="px-4 py-2 font-medium text-slate-800">{u.company || '—'}</td>
                  <td className="px-4 py-2 text-slate-700">{u.name || '—'}</td>
                  <td className="px-4 py-2 text-slate-700">{u.email}</td>
                  <td className="px-4 py-2 text-slate-600">{u.product_count}</td>
                  <td className="px-4 py-2 text-slate-600">{u.order_count}</td>
                  <td className="px-4 py-2 text-slate-500">{u.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.length === 0 && <p className="p-4 text-slate-500">{list.length === 0 ? 'No wholesalers yet.' : 'No wholesalers match search.'}</p>}
        </div>
      )}
    </div>
  )
}
