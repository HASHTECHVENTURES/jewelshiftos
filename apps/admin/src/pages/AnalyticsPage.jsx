import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell } from 'recharts'

const PRESETS = [
  { id: '7', label: 'Last 7 days' },
  { id: '30', label: 'Last 30 days' },
  { id: '90', label: 'Last 90 days' },
]

const COLORS = ['#4f46e5', '#059669', '#d97706', '#dc2626', '#7c3aed', '#0ea5e9']

export default function AnalyticsPage() {
  const [days, setDays] = useState(30)
  const [ordersOverTime, setOrdersOverTime] = useState([])
  const [revenueOverTime, setRevenueOverTime] = useState([])
  const [byCategory, setByCategory] = useState([])
  const [topProducts, setTopProducts] = useState([])
  const [topWholesalers, setTopWholesalers] = useState([])
  const [topRetailers, setTopRetailers] = useState([])
  const [topRetailerStores, setTopRetailerStores] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    load()
  }, [days])

  useEffect(() => {
    const channel = supabase.channel('admin-analytics-live').on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => load()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [days])

  async function load() {
    setLoading(true)
    const start = new Date()
    start.setDate(start.getDate() - Number(days))
    const startStr = start.toISOString()

    const { data: orders } = await supabase
      .from('orders')
      .select('id, total_amount, created_at, user_id, role_at_order, retailer_id')
      .gte('created_at', startStr)
      .in('status', ['new', 'accepted', 'in_production', 'shipped', 'delivered'])

    const orderIds = (orders || []).map((o) => o.id)

    const byDay = {}
    for (let d = 0; d < Number(days); d++) {
      const date = new Date(start)
      date.setDate(date.getDate() + d)
      const key = date.toISOString().slice(0, 10)
      byDay[key] = { date: key, orders: 0, revenue: 0 }
    }
    ;(orders || []).forEach((o) => {
      const key = o.created_at?.slice(0, 10)
      if (key && byDay[key]) {
        byDay[key].orders += 1
        byDay[key].revenue += Number(o.total_amount) || 0
      }
    })
    const sortedDays = Object.keys(byDay).sort()
    setOrdersOverTime(sortedDays.map((d) => ({ date: d, orders: byDay[d].orders })))
    setRevenueOverTime(sortedDays.map((d) => ({ date: d, revenue: byDay[d].revenue })))

    const { data: items } = await supabase.from('order_items').select('order_id, product_id, quantity').in('order_id', orderIds)
    const productIds = [...new Set((items || []).map((i) => i.product_id))]
    const { data: products } = await supabase.from('products').select('id, name, category, wholesaler_id').in('id', productIds)

    const categoryCount = {}
    const productQty = {}
    ;(items || []).forEach((oi) => {
      const p = (products || []).find((x) => x.id === oi.product_id)
      if (p) {
        categoryCount[p.category] = (categoryCount[p.category] || 0) + (oi.quantity || 0)
        productQty[p.id] = (productQty[p.id] || 0) + (oi.quantity || 0)
      }
    })
    setByCategory(Object.entries(categoryCount).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value))

    const productList = Object.entries(productQty)
      .map(([id, value]) => ({ id, name: (products || []).find((p) => p.id === id)?.name || id, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10)
    setTopProducts(productList)

    const revByWholesaler = {}
    ;(items || []).forEach((oi) => {
      const o = (orders || []).find((x) => x.id === oi.order_id)
      const p = (products || []).find((x) => x.id === oi.product_id)
      if (o && p) {
        const amt = (Number(o.total_amount) || 0) / (orders.filter((x) => x.id === oi.order_id).length || 1)
        revByWholesaler[p.wholesaler_id] = (revByWholesaler[p.wholesaler_id] || 0) + amt
      }
    })
    const wholesalerIds = Object.keys(revByWholesaler)
    const { data: wProfiles } = await supabase.from('profiles').select('id, company, email').in('id', wholesalerIds)
    setTopWholesalers(
      wholesalerIds
        .map((wid) => ({ id: wid, name: (wProfiles || []).find((p) => p.id === wid)?.company || (wProfiles || []).find((p) => p.id === wid)?.email || wid, value: Math.round(revByWholesaler[wid]) }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 10)
    )

    const revByRetailer = {}
    ;(orders || [])
      .filter((o) => o.role_at_order === 'retailer')
      .forEach((o) => {
        revByRetailer[o.user_id] = (revByRetailer[o.user_id] || 0) + (Number(o.total_amount) || 0)
      })
    const revByRetailerStore = {}
    ;(orders || [])
      .filter((o) => o.retailer_id)
      .forEach((o) => {
        revByRetailerStore[o.retailer_id] = (revByRetailerStore[o.retailer_id] || 0) + (Number(o.total_amount) || 0)
      })
    const retailerIds = Object.keys(revByRetailer)
    const retailerStoreIds = Object.keys(revByRetailerStore)
    const { data: rProfiles } = await supabase.from('profiles').select('id, company, email').in('id', [...new Set([...retailerIds, ...retailerStoreIds])])
    setTopRetailers(
      retailerIds
        .map((rid) => ({ id: rid, name: (rProfiles || []).find((p) => p.id === rid)?.company || (rProfiles || []).find((p) => p.id === rid)?.email || rid, value: Math.round(revByRetailer[rid]) }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 10)
    )
    setTopRetailerStores(
      retailerStoreIds
        .map((rid) => ({ id: rid, name: (rProfiles || []).find((p) => p.id === rid)?.company || (rProfiles || []).find((p) => p.id === rid)?.email || rid, value: Math.round(revByRetailerStore[rid]) }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 10)
    )

    setLoading(false)
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-7 w-28 bg-slate-200 animate-pulse rounded" />
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-white rounded-lg shadow border border-slate-200 p-4 h-64">
            <div className="h-5 w-36 bg-slate-200 animate-pulse rounded mb-4" />
            <div className="h-full bg-slate-100 animate-pulse rounded" />
          </div>
          <div className="bg-white rounded-lg shadow border border-slate-200 p-4 h-64">
            <div className="h-5 w-40 bg-slate-200 animate-pulse rounded mb-4" />
            <div className="h-full bg-slate-100 animate-pulse rounded" />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-semibold text-slate-800">Analytics</h2>
        <select value={days} onChange={(e) => setDays(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm">
          {PRESETS.map((p) => (
            <option key={p.id} value={p.id}>{p.label}</option>
          ))}
        </select>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow border border-slate-200 p-4">
          <h3 className="font-medium text-slate-800 mb-4">Orders over time</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={ordersOverTime}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Area type="monotone" dataKey="orders" stroke="#4f46e5" fill="#818cf8" fillOpacity={0.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow border border-slate-200 p-4">
          <h3 className="font-medium text-slate-800 mb-4">Revenue over time (₹)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueOverTime}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => (v >= 1e5 ? `${v / 1e5}L` : `${v / 1000}K`)} />
                <Tooltip formatter={(v) => [`₹${Number(v).toLocaleString('en-IN')}`, 'Revenue']} />
                <Area type="monotone" dataKey="revenue" stroke="#059669" fill="#34d399" fillOpacity={0.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow border border-slate-200 p-4">
          <h3 className="font-medium text-slate-800 mb-4">By category (units sold)</h3>
          <div className="h-64">
            {byCategory.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={byCategory} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={(e) => `${e.name}: ${e.value}`}>
                    {byCategory.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-slate-500 text-sm">No category data in this period.</p>
            )}
          </div>
        </div>
        <div className="bg-white rounded-lg shadow border border-slate-200 p-4">
          <h3 className="font-medium text-slate-800 mb-4">Top products (quantity)</h3>
          <div className="h-64 overflow-y-auto">
            {topProducts.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topProducts} layout="vertical" margin={{ left: 80 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" tick={{ fontSize: 10 }} />
                  <YAxis type="category" dataKey="name" width={75} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#4f46e5" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-slate-500 text-sm">No product data in this period.</p>
            )}
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
          <h3 className="px-4 py-3 border-b border-slate-200 font-medium text-slate-800">Top wholesalers (revenue ₹)</h3>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Wholesaler</th>
                  <th className="text-right px-4 py-2 font-medium text-slate-700">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {topWholesalers.map((w) => (
                  <tr key={w.id} className="border-t border-slate-100">
                    <td className="px-4 py-2 text-slate-800">{String(w.name).slice(0, 36)}</td>
                    <td className="px-4 py-2 text-right text-slate-700">₹{Number(w.value).toLocaleString('en-IN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {topWholesalers.length === 0 && <p className="p-4 text-slate-500">No data.</p>}
        </div>
        <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
          <h3 className="px-4 py-3 border-b border-slate-200 font-medium text-slate-800">Top retailers (B2B buyer revenue ₹)</h3>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Retailer</th>
                  <th className="text-right px-4 py-2 font-medium text-slate-700">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {topRetailers.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="px-4 py-2 text-slate-800">{String(r.name).slice(0, 36)}</td>
                    <td className="px-4 py-2 text-right text-slate-700">₹{Number(r.value).toLocaleString('en-IN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {topRetailers.length === 0 && <p className="p-4 text-slate-500">No data.</p>}
        </div>
        <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
          <h3 className="px-4 py-3 border-b border-slate-200 font-medium text-slate-800">Top stores (B2C revenue ₹)</h3>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Store / Retailer</th>
                  <th className="text-right px-4 py-2 font-medium text-slate-700">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {topRetailerStores.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="px-4 py-2 text-slate-800">{String(r.name).slice(0, 36)}</td>
                    <td className="px-4 py-2 text-right text-slate-700">₹{Number(r.value).toLocaleString('en-IN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {topRetailerStores.length === 0 && <p className="p-4 text-slate-500">No B2C data.</p>}
        </div>
      </div>
    </div>
  )
}
