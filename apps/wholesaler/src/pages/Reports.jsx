import { useEffect, useState, useCallback, useMemo } from 'react'
import { supabase } from '../lib/supabase'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'

const PRESET_RANGES = [
  { label: 'Last 7 Days', value: '7days' },
  { label: 'Last 30 Days', value: '30days' },
  { label: 'Last 6 Months', value: '6months' },
  { label: 'Last Year', value: '1year' },
  { label: 'Custom Range', value: 'custom' },
]

export default function Reports() {
  const [period, setPeriod] = useState('6months')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [orders, setOrders] = useState([])
  const [settlements, setSettlements] = useState([])
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [userId, setUserId] = useState(null)
  const [toast, setToast] = useState(null)

  function showToast(msg) { setToast(msg); setTimeout(() => setToast(null), 3000) }

  const loadReportData = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    setUserId(user?.id)
    const [{ data: ordersData }, { data: profiles }, { data: settlementsData }, { data: productsData }] = await Promise.all([
      supabase.from('orders').select('*, order_items(*, products(*))').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, email, name, company'),
      supabase.from('settlements').select('*').eq('wholesaler_id', user.id),
      supabase.from('products').select('*').eq('wholesaler_id', user.id),
    ])
    const pm = Object.fromEntries((profiles ?? []).map(p => [p.id, p]))
    const wo = (ordersData ?? []).filter(o => o.order_items?.some(i => i.products?.wholesaler_id === user.id))
    const enriched = wo.map(o => ({
      ...o,
      retailer: pm[o.user_id] || { email: 'Unknown' },
      total: o.order_items?.reduce((s, it) => s + (it.unit_price_at_order || 0) * (it.quantity || 0), 0) || 0,
    }))
    setOrders(enriched)
    setSettlements(settlementsData ?? [])
    setProducts(productsData ?? [])
    setLoading(false)
  }, [])

  useEffect(() => { loadReportData() }, [loadReportData])

  useEffect(() => {
    const channel = supabase.channel('wholesaler-reports-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => loadReportData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settlements' }, () => loadReportData())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [loadReportData])

  const dateRange = useMemo(() => {
    const now = new Date()
    if (period === 'custom' && customFrom && customTo) {
      return { from: new Date(customFrom), to: new Date(customTo) }
    }
    const daysMap = { '7days': 7, '30days': 30, '6months': 180, '1year': 365 }
    const days = daysMap[period] || 180
    const from = new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
    return { from, to: now }
  }, [period, customFrom, customTo])

  const filteredOrders = useMemo(() => orders.filter(o => {
    const d = new Date(o.created_at)
    return d >= dateRange.from && d <= dateRange.to
  }), [orders, dateRange])

  const filteredSettlements = useMemo(() => settlements.filter(s => {
    const d = new Date(s.created_at)
    return d >= dateRange.from && d <= dateRange.to
  }), [settlements, dateRange])

  const totalRevenue = filteredOrders.reduce((s, o) => s + (o.total || 0), 0)
  const completedOrders = filteredOrders.filter(o => ['shipped', 'delivered'].includes(o.status))
  const avgOrderValue = completedOrders.length ? completedOrders.reduce((s, o) => s + (o.total || 0), 0) / completedOrders.length : 0

  const paymentsReceived = filteredSettlements.filter(s => s.status === 'completed').reduce((sum, s) => sum + Number(s.amount), 0)
  const paymentsPending = filteredSettlements.filter(s => s.status !== 'completed').reduce((sum, s) => sum + (Number(s.amount) - (Number(s.amount_paid) || 0)), 0)

  const lowStockCount = products.filter(p => p.stock_quantity !== null && p.stock_quantity <= (p.low_stock_threshold || 5)).length

  const revenueByDate = useMemo(() => {
    const byDay = {}
    filteredOrders.forEach(o => {
      const d = new Date(o.created_at).toISOString().slice(0, 10)
      byDay[d] = (byDay[d] || 0) + (o.total || 0)
    })
    return Object.entries(byDay).sort((a, b) => a[0].localeCompare(b[0])).map(([date, value]) => ({ date, value }))
  }, [filteredOrders])

  const productRevenue = useMemo(() => {
    const map = {}
    filteredOrders.forEach(o => {
      o.order_items?.forEach(it => {
        const name = it.products?.name || 'Unknown'
        if (!map[name]) map[name] = { name, category: it.products?.category || '—', sold: 0, revenue: 0 }
        map[name].sold += it.quantity || 0
        map[name].revenue += (it.unit_price_at_order || 0) * (it.quantity || 0)
      })
    })
    return Object.values(map).sort((a, b) => b.revenue - a.revenue).slice(0, 6)
  }, [filteredOrders])

  const topClients = useMemo(() => {
    const map = {}
    filteredOrders.forEach(o => {
      const name = o.retailer?.company || o.retailer?.name || o.retailer?.email || 'Unknown'
      if (!map[name]) map[name] = { name, orders: 0, spent: 0 }
      map[name].orders += 1
      map[name].spent += o.total || 0
    })
    return Object.values(map).sort((a, b) => b.spent - a.spent).slice(0, 5)
  }, [filteredOrders])

  const categoryPct = useMemo(() => {
    const map = {}
    filteredOrders.forEach(o => {
      o.order_items?.forEach(it => {
        const cat = it.products?.category || 'Other'
        map[cat] = (map[cat] || 0) + (it.unit_price_at_order || 0) * (it.quantity || 0)
      })
    })
    const total = Object.values(map).reduce((a, b) => a + b, 0)
    if (!total) return []
    return Object.entries(map).map(([cat, rev]) => ({ cat, pct: Math.round((rev / total) * 100), revenue: rev })).sort((a, b) => b.pct - a.pct)
  }, [filteredOrders])

  function exportSalesCSV() {
    if (filteredOrders.length === 0) return
    const headers = ['Order ID', 'Date', 'Client', 'Items', 'Amount', 'Status']
    const rows = filteredOrders.map(o => [
      o.id, new Date(o.created_at).toISOString().slice(0, 10),
      o.retailer?.company || o.retailer?.name || o.retailer?.email || '',
      o.order_items?.length || 0, o.total, o.status
    ])
    downloadCSV([headers, ...rows], `sales-report-${new Date().toISOString().slice(0, 10)}.csv`)
    showToast('Sales report exported')
  }

  function exportPaymentsCSV() {
    if (filteredSettlements.length === 0) return
    const headers = ['Settlement ID', 'Client', 'Amount', 'Paid', 'Status', 'Due Date']
    const rows = filteredSettlements.map(s => [
      `STL-${s.id.slice(0, 8).toUpperCase()}`, s.client_name || '',
      s.amount, s.amount_paid || 0, s.status, s.due_date || ''
    ])
    downloadCSV([headers, ...rows], `payments-report-${new Date().toISOString().slice(0, 10)}.csv`)
    showToast('Payments report exported')
  }

  function exportInventoryCSV() {
    if (products.length === 0) return
    const headers = ['SKU', 'Name', 'Category', 'Karat', 'Stock', 'Low Stock Threshold', 'Status']
    const rows = products.map(p => [p.sku, p.name, p.category, p.karat, p.stock_quantity ?? '', p.low_stock_threshold ?? '', p.status])
    downloadCSV([headers, ...rows], `inventory-report-${new Date().toISOString().slice(0, 10)}.csv`)
    showToast('Inventory report exported')
  }

  function downloadCSV(data, filename) {
    const csv = data.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  if (loading) return <div className="p-6 flex justify-center"><div className="w-10 h-10 border-4 border-gold-500 border-t-transparent rounded-full animate-spin" /></div>

  return (
    <div className="space-y-6">
      {toast && <div className="fixed top-4 right-4 z-50 bg-navy-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium">{toast}</div>}

      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-navy-900">Reports</h1>
          <p className="text-sm text-gray-500 mt-0.5">Sales, payments, and inventory analytics</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <select value={period} onChange={e => setPeriod(e.target.value)} className="px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm">
            {PRESET_RANGES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
          {period === 'custom' && (
            <>
              <input type="date" value={customFrom} onChange={e => setCustomFrom(e.target.value)} className="px-3 py-2 border border-gray-200 rounded-xl text-sm" />
              <span className="text-gray-400">to</span>
              <input type="date" value={customTo} onChange={e => setCustomTo(e.target.value)} className="px-3 py-2 border border-gray-200 rounded-xl text-sm" />
            </>
          )}
        </div>
      </div>

      {/* Export Buttons */}
      <div className="flex gap-2 flex-wrap">
        <ExportBtn onClick={exportSalesCSV} label="Export Sales" />
        <ExportBtn onClick={exportPaymentsCSV} label="Export Payments" />
        <ExportBtn onClick={exportInventoryCSV} label="Export Inventory" />
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Revenue', value: formatCurrency(totalRevenue) },
          { label: 'Orders', value: `${filteredOrders.length} (${completedOrders.length} completed)` },
          { label: 'Avg Order', value: formatCurrency(avgOrderValue) },
          { label: 'Payments Received', value: formatCurrency(paymentsReceived), color: 'text-emerald-600' },
        ].map((s, i) => (
          <div key={i} className="bg-white rounded-2xl border border-gray-100 p-5">
            <p className="text-xs text-gray-500 mb-1">{s.label}</p>
            <p className={`text-2xl font-bold ${s.color || 'text-navy-900'}`}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Payments Pending" value={formatCurrency(paymentsPending)} color="text-amber-600" />
        <StatCard label="Low Stock Items" value={lowStockCount} color={lowStockCount > 0 ? 'text-red-600' : 'text-gray-500'} />
        <StatCard label="Products" value={products.length} />
        <StatCard label="Settlements" value={filteredSettlements.length} />
      </div>

      {/* Revenue Trend Line Chart */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6">
        <h2 className="text-lg font-semibold text-navy-900 mb-5">Revenue Trend</h2>
        {revenueByDate.length === 0 ? (
          <p className="text-gray-500 text-sm py-12 text-center">No orders in this period.</p>
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={revenueByDate} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={d => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={v => `₹${(v / 1000).toFixed(0)}K`} />
                <Tooltip formatter={(v) => [`₹${Number(v).toLocaleString('en-IN')}`, 'Revenue']} labelFormatter={d => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} />
                <Line type="monotone" dataKey="value" stroke="#d4a800" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Products */}
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div className="p-5 border-b border-gray-100">
            <h2 className="text-lg font-semibold text-navy-900">Top Products</h2>
          </div>
          <div className="divide-y divide-gray-50">
            {productRevenue.length === 0 ? (
              <div className="px-5 py-8 text-center text-gray-500 text-sm">No product sales.</div>
            ) : (
              productRevenue.map((p, i) => (
                <div key={i} className="flex items-center gap-4 px-5 py-3.5 hover:bg-cream-100/30">
                  <span className="w-7 h-7 rounded-full bg-cream-100 flex items-center justify-center text-xs font-bold text-navy-900">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-navy-900 truncate">{p.name}</p>
                    <p className="text-xs text-gray-500">{p.category} • {p.sold} sold</p>
                  </div>
                  <p className="text-sm font-semibold text-navy-900">{formatCurrency(p.revenue)}</p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Top Clients */}
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div className="p-5 border-b border-gray-100">
            <h2 className="text-lg font-semibold text-navy-900">Top Clients</h2>
          </div>
          <div className="divide-y divide-gray-50">
            {topClients.length === 0 ? (
              <div className="px-5 py-8 text-center text-gray-500 text-sm">No client orders.</div>
            ) : (
              topClients.map((c, i) => (
                <div key={i} className="flex items-center gap-4 px-5 py-3.5 hover:bg-cream-100/30">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-navy-800 to-navy-900 flex items-center justify-center overflow-hidden">
                    <img src={`https://api.dicebear.com/7.x/initials/svg?seed=${c.name}`} alt="" className="w-full h-full" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-navy-900 truncate">{c.name}</p>
                    <p className="text-xs text-gray-500">{c.orders} orders</p>
                  </div>
                  <p className="text-sm font-semibold text-navy-900">{formatCurrency(c.spent)}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6">
        <h2 className="text-lg font-semibold text-navy-900 mb-4">Category Breakdown</h2>
        {categoryPct.length === 0 ? (
          <p className="text-gray-500 text-sm">No category data.</p>
        ) : (
          <div className="space-y-3">
            {categoryPct.map(c => (
              <div key={c.cat} className="flex items-center gap-4">
                <span className="text-sm text-gray-600 w-24 truncate">{c.cat}</span>
                <div className="flex-1 h-3 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full rounded-full bg-gold-500" style={{ width: `${c.pct}%` }} />
                </div>
                <span className="text-sm font-semibold text-navy-900 w-16 text-right">{c.pct}%</span>
                <span className="text-xs text-gray-400 w-20 text-right">{formatCurrency(c.revenue)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function StatCard({ label, value, color = 'text-navy-900' }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-5">
      <p className="text-xs text-gray-500 mb-1">{label}</p>
      <p className={`text-xl font-bold ${color}`}>{value}</p>
    </div>
  )
}

function ExportBtn({ onClick, label }) {
  return (
    <button onClick={onClick} className="px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-medium hover:bg-gray-50 flex items-center gap-2">
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
      {label}
    </button>
  )
}

function formatCurrency(value) {
  if (value >= 100000) return `₹${(value / 100000).toFixed(1)}L`
  if (value >= 1000) return `₹${(value / 1000).toFixed(1)}K`
  return `₹${value.toLocaleString('en-IN')}`
}

