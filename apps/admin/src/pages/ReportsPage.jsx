import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export default function ReportsPage() {
  const [period, setPeriod] = useState('month')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [stats, setStats] = useState({ orders: 0, revenue: 0, revenueB2B: 0, revenueB2C: 0, byRole: {}, byWholesaler: [], byRetailer: [] })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    load()
  }, [period, customFrom, customTo])

  useEffect(() => {
    const channel = supabase.channel('admin-reports-live').on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => load()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [period, customFrom, customTo])

  async function load() {
    setLoading(true)
    const now = new Date()
    let startStr
    if (period === 'custom' && customFrom && customTo) {
      startStr = customFrom + 'T00:00:00'
    } else if (period !== 'custom') {
      let start
      if (period === 'today') {
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
      } else if (period === 'week') {
        start = new Date(now)
        start.setDate(start.getDate() - 7)
      } else {
        start = new Date(now.getFullYear(), now.getMonth(), 1)
      }
      startStr = start.toISOString()
    } else {
      setLoading(false)
      return
    }
    let endStr = null
    if (period === 'custom' && customTo) endStr = customTo + 'T23:59:59'
    let ordersQ = supabase.from('orders').select('id, total_amount, role_at_order, user_id, retailer_id').gte('created_at', startStr).in('status', ['new', 'accepted', 'in_production', 'shipped', 'delivered'])
    if (endStr) ordersQ = ordersQ.lte('created_at', endStr)
    const { data: orders } = await ordersQ
    const revenue = (orders || []).reduce((s, o) => s + (Number(o.total_amount) || 0), 0)
    const revenueB2C = (orders || []).filter((o) => o.retailer_id).reduce((s, o) => s + (Number(o.total_amount) || 0), 0)
    const revenueB2B = revenue - revenueB2C
    const byRole = {}
    ;(orders || []).forEach((o) => { byRole[o.role_at_order] = (byRole[o.role_at_order] || 0) + 1 })
    const orderIds = (orders || []).map((o) => o.id)
    const { data: items } = await supabase.from('order_items').select('order_id, product_id').in('order_id', orderIds)
    const productIds = [...new Set((items || []).map((i) => i.product_id))]
    const { data: prods } = await supabase.from('products').select('id, wholesaler_id').in('id', productIds)
    const revByWholesaler = {}
    ;(items || []).forEach((oi) => {
      const o = orders.find((x) => x.id === oi.order_id)
      const p = (prods || []).find((x) => x.id === oi.product_id)
      if (o && p) revByWholesaler[p.wholesaler_id] = (revByWholesaler[p.wholesaler_id] || 0) + (Number(o.total_amount) || 0) / (orders.filter((x) => x.id === oi.order_id).length || 1)
    })
    const wholesalerIds = Object.keys(revByWholesaler)
    const { data: profs } = await supabase.from('profiles').select('id, company, email').in('id', wholesalerIds)
    const byWholesaler = wholesalerIds.map((wid) => ({ id: wid, name: (profs || []).find((p) => p.id === wid)?.company || (profs || []).find((p) => p.id === wid)?.email || wid, revenue: revByWholesaler[wid] })).sort((a, b) => b.revenue - a.revenue)
    const revByRetailer = {}
    ;(orders || []).filter((o) => o.retailer_id).forEach((o) => {
      revByRetailer[o.retailer_id] = (revByRetailer[o.retailer_id] || 0) + (Number(o.total_amount) || 0)
    })
    const retailerIds = Object.keys(revByRetailer)
    const { data: rProfs } = await supabase.from('profiles').select('id, company, email').in('id', retailerIds)
    const byRetailer = retailerIds.map((rid) => ({ id: rid, name: (rProfs || []).find((p) => p.id === rid)?.company || (rProfs || []).find((p) => p.id === rid)?.email || rid, revenue: revByRetailer[rid] })).sort((a, b) => b.revenue - a.revenue)
    setStats({ orders: orders?.length || 0, revenue, revenueB2B, revenueB2C, byRole, byWholesaler, byRetailer })
    setLoading(false)
  }

  function exportOrdersCSV() {
    const headers = ['Period', 'Orders', 'Revenue (₹)']
    const row = [period, stats.orders, stats.revenue]
    const csv = [headers.join(','), row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `report-${period}-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const periodLabel = { today: 'Today', week: 'Last 7 days', month: 'This month', custom: customFrom && customTo ? `${customFrom} to ${customTo}` : 'Custom range' }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-semibold text-slate-800">Reports</h2>
        <div className="flex gap-2 items-center">
          <select value={period} onChange={(e) => setPeriod(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm">
            <option value="today">Today</option>
            <option value="week">Last 7 days</option>
            <option value="month">This month</option>
            <option value="custom">Custom range</option>
          </select>
          {period === 'custom' && (
            <>
              <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="px-2 py-1.5 border rounded text-sm" />
              <span className="text-slate-500">to</span>
              <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="px-2 py-1.5 border rounded text-sm" />
            </>
          )}
          <button onClick={exportOrdersCSV} className="px-3 py-1.5 bg-slate-200 text-slate-700 rounded text-sm hover:bg-slate-300">Export CSV</button>
        </div>
      </div>
      {loading ? (
        <div className="space-y-6">
          <div className="h-7 w-24 bg-slate-200 animate-pulse rounded" />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="bg-white rounded-lg shadow border border-slate-200 p-4">
                <div className="h-4 w-16 bg-slate-200 animate-pulse rounded mb-2" />
                <div className="h-8 w-24 bg-slate-200 animate-pulse rounded" />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white rounded-lg shadow border border-slate-200 p-4">
              <p className="text-sm text-slate-500">Period</p>
              <p className="text-xl font-semibold text-slate-800">{periodLabel[period]}</p>
            </div>
            <div className="bg-white rounded-lg shadow border border-slate-200 p-4">
              <p className="text-sm text-slate-500">Orders</p>
              <p className="text-xl font-semibold text-slate-800">{stats.orders}</p>
            </div>
            <div className="bg-white rounded-lg shadow border border-slate-200 p-4">
              <p className="text-sm text-slate-500">Revenue (total)</p>
              <p className="text-xl font-semibold text-slate-800">₹{Number(stats.revenue).toLocaleString('en-IN')}</p>
            </div>
            <div className="bg-white rounded-lg shadow border border-slate-200 p-4">
              <p className="text-sm text-slate-500">B2B / B2C</p>
              <p className="text-sm font-semibold text-slate-800">₹{Number(stats.revenueB2B ?? stats.revenue).toLocaleString('en-IN')} / ₹{Number(stats.revenueB2C ?? 0).toLocaleString('en-IN')}</p>
            </div>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
              <h3 className="px-4 py-3 border-b border-slate-200 font-medium text-slate-800">By role (orders)</h3>
              <ul className="p-4 space-y-2 text-sm">
                {Object.entries(stats.byRole).map(([role, count]) => (
                  <li key={role} className="flex justify-between"><span className="text-slate-700">{role}</span><span className="font-medium">{count}</span></li>
                ))}
                {Object.keys(stats.byRole).length === 0 && <li className="text-slate-500">No orders in this period.</li>}
              </ul>
            </div>
            <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
              <h3 className="px-4 py-3 border-b border-slate-200 font-medium text-slate-800">By wholesaler (B2B revenue)</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50"><tr><th className="text-left px-4 py-2 font-medium text-slate-700">Wholesaler</th><th className="text-left px-4 py-2 font-medium text-slate-700">Revenue</th></tr></thead>
                  <tbody>
                    {stats.byWholesaler.slice(0, 15).map((w) => (
                      <tr key={w.id} className="border-t border-slate-100"><td className="px-4 py-2 text-slate-800">{String(w.name).slice(0, 32)}</td><td className="px-4 py-2 text-slate-700">₹{Number(w.revenue).toLocaleString('en-IN')}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {stats.byWholesaler.length === 0 && <p className="p-4 text-slate-500">No data.</p>}
            </div>
            <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
              <h3 className="px-4 py-3 border-b border-slate-200 font-medium text-slate-800">By retailer (B2C revenue)</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50"><tr><th className="text-left px-4 py-2 font-medium text-slate-700">Retailer</th><th className="text-left px-4 py-2 font-medium text-slate-700">Revenue</th></tr></thead>
                  <tbody>
                    {(stats.byRetailer || []).slice(0, 15).map((r) => (
                      <tr key={r.id} className="border-t border-slate-100"><td className="px-4 py-2 text-slate-800">{String(r.name).slice(0, 32)}</td><td className="px-4 py-2 text-slate-700">₹{Number(r.revenue).toLocaleString('en-IN')}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {(stats.byRetailer || []).length === 0 && <p className="p-4 text-slate-500">No B2C data.</p>}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
