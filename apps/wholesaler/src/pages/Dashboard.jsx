import { useEffect, useState, useRef, useCallback } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { XAxis, YAxis, Tooltip, ResponsiveContainer, Area, AreaChart, BarChart, Bar, PieChart, Pie, Cell, Legend } from 'recharts'
import { supabase } from '../lib/supabase'

const STATUS_LABELS = { new: 'New', accepted: 'Accepted', in_production: 'In Production', shipped: 'Shipped', delivered: 'Delivered' }
const STATUS_BADGE = {
  new: 'bg-navy-900/10 text-navy-800 border-navy-200',
  accepted: 'bg-gold-50 text-gold-700 border-gold-200',
  in_production: 'bg-navy-900/10 text-navy-800 border-navy-200',
  shipped: 'bg-navy-900/10 text-navy-800 border-navy-200',
  delivered: 'bg-green-50 text-green-800 border-green-200',
}
const PAGE_SIZE = 5
const MARGIN_PERCENT = 12

function formatRelativeTime(dateStr) {
  if (!dateStr) return 'Just now'
  const d = new Date(dateStr)
  const sec = Math.floor((Date.now() - d) / 1000)
  if (sec < 60) return `${sec} sec ago`
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min} min ago`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr} hr ago`
  return d.toLocaleDateString()
}

export default function Dashboard() {
  const navigate = useNavigate()
  const [goldRate, setGoldRate] = useState(null)
  const [goldHistory, setGoldHistory] = useState([])
  const [products, setProducts] = useState([])
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [autoSync, setAutoSync] = useState(true)
  const [goldPeriod, setGoldPeriod] = useState('24h')
  const [orderPage, setOrderPage] = useState(1)
  const [dragOver, setDragOver] = useState(false)
  const fileInputRef = useRef(null)

  const loadGold = useCallback(async () => {
    const [rateRes, historyRes] = await Promise.all([
      supabase.from('gold_rate').select('*').order('updated_at', { ascending: false }).limit(1).single(),
      supabase.from('gold_rate_history').select('rate_per_gm, effective_from').order('effective_from', { ascending: true }),
    ])
    setGoldRate(rateRes.data ?? null)
    const raw = historyRes.data ?? []
    const now = Date.now()
    const cutoff24h = now - 24 * 60 * 60 * 1000
    const cutoff7d = now - 7 * 24 * 60 * 60 * 1000
    const cutoff = goldPeriod === '24h' ? cutoff24h : cutoff7d
    const filtered = raw.filter(r => new Date(r.effective_from).getTime() >= cutoff)
    setGoldHistory(filtered.map(r => ({ time: new Date(r.effective_from).getTime(), rate: Number(r.rate_per_gm), value: Number(r.rate_per_gm) })))
  }, [goldPeriod])

  const loadData = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    const [productsRes, ordersRes, profilesRes] = await Promise.all([
      supabase.from('products').select('id, name, status, created_at, image_url').eq('wholesaler_id', user.id).order('created_at', { ascending: false }).limit(10),
      supabase.from('orders').select('*, order_items(*, products(*))').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, email, name, company'),
    ])
    setProducts(productsRes.data ?? [])
    const wo = (ordersRes.data ?? []).filter(o => o.order_items?.some(i => i.products?.wholesaler_id === user.id))
    const pm = Object.fromEntries((profilesRes.data ?? []).map(p => [p.id, p]))
    setOrders(wo.map(o => ({ ...o, retailer: pm[o.user_id] || { email: '—', name: null, company: null } })))
    setLoading(false)
  }, [])

  useEffect(() => { loadData() }, [loadData])
  useEffect(() => { loadGold() }, [loadGold])
  useEffect(() => {
    if (!autoSync) return
    const t = setInterval(loadGold, 30000)
    return () => clearInterval(t)
  }, [autoSync, loadGold])

  // Realtime: refresh when orders or gold rate change
  useEffect(() => {
    const channel = supabase
      .channel('wholesaler-dashboard-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gold_rate' }, () => loadGold())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [loadData, loadGold])

  async function updateOrderStatus(orderId, newStatus, order) {
    await supabase.from('orders').update({ status: newStatus }).eq('id', orderId)
    if (newStatus === 'accepted' && order) {
      const total = order.order_items?.reduce((s, it) => s + (it.unit_price_at_order || 0) * (it.quantity || 0), 0) || 0
      const clientName = order.retailer?.company || order.retailer?.name || order.retailer?.email || 'Retailer'
      const { data: { user } } = await supabase.auth.getUser()
      const dueDate = new Date()
      dueDate.setDate(dueDate.getDate() + 7)
      await supabase.from('settlements').insert({
        wholesaler_id: user.id,
        order_id: orderId,
        client_name: clientName,
        amount: total,
        status: 'pending',
        due_date: dueDate.toISOString().slice(0, 10),
      })
    }
    loadData()
  }

  function orderAmount(order) {
    if (order.total_amount != null && order.total_amount >= 0) return Number(order.total_amount)
    return order.order_items?.reduce((s, i) => s + (i.unit_price_at_order || 0) * (i.quantity || 0), 0) || 0
  }

  function orderItemSummary(order) {
    const count = order.order_items?.length || 0
    const names = [...new Set((order.order_items ?? []).map(i => i.products?.name || 'Item').filter(Boolean))]
    if (count <= 1 && names[0]) return names[0] || `${count} items`
    if (names.length === 1) return `${count} ${names[0]}s`
    return `${count} items`
  }

  const paginatedOrders = orders.slice((orderPage - 1) * PAGE_SIZE, orderPage * PAGE_SIZE)
  const totalOrderPages = Math.max(1, Math.ceil(orders.length / PAGE_SIZE))

  // Summary stats for dashboard
  const totalRevenue = orders.reduce((s, o) => s + orderAmount(o), 0)
  const deliveredCount = orders.filter((o) => o.status === 'delivered').length
  const ordersByStatusData = Object.entries(
    orders.reduce((acc, o) => {
      const st = o.status || 'new'
      acc[st] = (acc[st] || 0) + 1
      return acc
    }, {})
  ).map(([name, count]) => ({ name: STATUS_LABELS[name] || name, value: count, fill: name === 'delivered' ? '#22c55e' : name === 'new' ? '#1e3a5f' : '#b8860b' }))
  const recentOrderAmounts = orders.slice(0, 6).map((o) => ({ order: `#${String(o.id).slice(0, 6).toUpperCase()}`, amount: orderAmount(o) }))

  const onFileDrop = (e) => {
    e.preventDefault()
    setDragOver(false)
    const files = e.dataTransfer?.files || e.target?.files
    if (files?.length) navigate('/inventory?tab=upload')
  }

  if (loading) return <div className="p-8 flex items-center justify-center h-64"><div className="w-10 h-10 border-4 border-gold-500 border-t-transparent rounded-full animate-spin" /></div>

  return (
    <div className="space-y-6">
      {/* Summary stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Total Orders</p>
          <p className="text-2xl font-display font-bold text-navy-900 mt-1">{orders.length}</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Revenue</p>
          <p className="text-2xl font-display font-bold text-gold-600 mt-1">₹{(totalRevenue / 1e5).toFixed(1)}L</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Recent Products</p>
          <p className="text-2xl font-display font-bold text-navy-900 mt-1">{products.length}</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Delivered</p>
          <p className="text-2xl font-display font-bold text-green-600 mt-1">{deliveredCount}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Inventory Upload (no Quick Add) */}
        <div className="lg:col-span-1 bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div className="p-5 border-b border-gray-100">
            <h2 className="text-lg font-semibold text-navy-900">Inventory Upload</h2>
          </div>
          <div className="p-5 space-y-4">
            <Link to="/inventory?tab=upload" className="block w-full py-3 bg-navy-900 text-white font-semibold rounded-xl text-center text-sm border-2 border-gold-400 hover:bg-navy-800">Upload Inventory</Link>
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onFileDrop}
              className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors ${dragOver ? 'border-gold-400 bg-gold-50/50' : 'border-gray-200 bg-gray-50/50'}`}
            >
              <input ref={fileInputRef} type="file" accept=".csv,.xlsx" multiple className="hidden" onChange={onFileDrop} />
              <button type="button" onClick={() => fileInputRef.current?.click()} className="w-full focus:outline-none">
                <svg className="w-12 h-12 mx-auto text-gray-400 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg>
                <p className="text-sm text-gray-600 font-medium">Drag & Drop Files Here</p>
              </button>
            </div>
            <div>
              <p className="text-xs font-semibold text-navy-800 mb-2">Recent Uploads</p>
              <ul className="space-y-2">
                {products.length === 0 ? (
                  <li className="text-xs text-gray-400 py-2">No recent products. Use Upload Inventory.</li>
                ) : (
                  products.slice(0, 3).map((p) => (
                    <li key={p.id} className="flex items-center gap-3 py-2 border-b border-gray-50 last:border-0">
                      <div className="w-10 h-10 rounded-lg bg-gray-100 overflow-hidden flex-shrink-0">
                        {p.image_url ? <img src={p.image_url} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-gray-400"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14" /></svg></div>}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-navy-900 truncate">{p.name || 'Unnamed'}</p>
                        <span className={`inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-semibold border ${p.status === 'published' ? 'bg-gold-50 text-gold-700 border-gold-200' : 'bg-navy-900/10 text-navy-700 border-navy-200'}`}>
                          {p.status === 'published' ? 'Completed' : 'Draft'}
                        </span>
                      </div>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </div>
        </div>

        {/* Right column: Gold + Orders */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          {/* Live Gold Pricing */}
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            <div className="p-5 border-b border-gray-100 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-navy-900">Live Gold Pricing</h2>
              <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded-lg border border-gray-200">Integration</span>
            </div>
            <div className="p-5">
              <p className="text-2xl font-display font-bold text-navy-900">Gold Spot (24K): <span className="text-gold-600">₹{(goldRate?.rate_per_gm ?? 0).toLocaleString('en-IN')}</span> / g</p>
              <p className="text-xs text-gray-500 mt-1">Last updated: {formatRelativeTime(goldRate?.updated_at)}</p>
              <div className="h-[180px] mt-4">
                {goldHistory.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={goldHistory} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <defs><linearGradient id="goldGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#d4af37" stopOpacity={0.3} /><stop offset="100%" stopColor="#d4af37" stopOpacity={0} /></linearGradient></defs>
                      <XAxis dataKey="time" hide tickFormatter={(t) => new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} />
                      <YAxis hide domain={['dataMin - 50', 'dataMax + 50']} />
                      <Tooltip content={({ payload }) => payload?.[0] ? <div className="bg-white border border-gray-200 rounded-lg shadow px-3 py-2 text-xs">₹{payload[0].value?.toLocaleString('en-IN')} / g</div> : null} />
                      <Area type="monotone" dataKey="rate" stroke="#b8860b" strokeWidth={2} fill="url(#goldGrad)" />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-gray-400 text-sm">No history yet. Rate updates will appear here.</div>
                )}
              </div>
              <div className="flex items-center justify-between mt-3 flex-wrap gap-2">
                <select value={goldPeriod} onChange={(e) => setGoldPeriod(e.target.value)} className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 text-navy-800 bg-white">
                  <option value="24h">Last 24 Hours</option>
                  <option value="7d">Last 7 Days</option>
                </select>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-500">Auto-sync</span>
                  <button type="button" role="switch" aria-checked={autoSync} onClick={() => setAutoSync((v) => !v)} className={`relative w-10 h-5 rounded-full transition-colors ${autoSync ? 'bg-gold-500' : 'bg-gray-200'}`}>
                    <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${autoSync ? 'left-5' : 'left-0.5'}`} />
                  </button>
                  <span className="text-xs font-medium text-navy-800">{autoSync ? 'ON' : 'OFF'}</span>
                </div>
                <span className="text-xs text-gray-600">Margin: +{MARGIN_PERCENT}%</span>
              </div>
            </div>
          </div>

          {/* Charts row: Orders by status + Order amounts */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
              <div className="p-4 border-b border-gray-100">
                <h3 className="text-sm font-semibold text-navy-900">Orders by Status</h3>
              </div>
              <div className="p-4 h-[220px]">
                {ordersByStatusData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={ordersByStatusData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70} label={({ name, value }) => `${name}: ${value}`}>
                        {ordersByStatusData.map((_, i) => (
                          <Cell key={i} fill={ordersByStatusData[i].fill} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => [v, 'Orders']} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-gray-400 text-sm">No orders yet</div>
                )}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
              <div className="p-4 border-b border-gray-100">
                <h3 className="text-sm font-semibold text-navy-900">Recent Order Amounts</h3>
              </div>
              <div className="p-4 h-[220px]">
                {recentOrderAmounts.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={recentOrderAmounts} margin={{ top: 8, right: 8, left: 0, bottom: 24 }}>
                      <XAxis dataKey="order" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => `₹${(v / 1e5).toFixed(0)}L`} />
                      <Tooltip formatter={(v) => [`₹${Number(v).toLocaleString('en-IN')}`, 'Amount']} />
                      <Bar dataKey="amount" fill="#b8860b" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-gray-400 text-sm">No orders yet</div>
                )}
              </div>
            </div>
          </div>

          {/* Order Management */}
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden flex-1 min-h-0 flex flex-col">
            <div className="p-5 border-b border-gray-100">
              <h2 className="text-lg font-semibold text-navy-900">Order Management</h2>
            </div>
            <div className="overflow-x-auto flex-1 min-h-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100">
                    {['Order ID', 'Retailer', 'Items', 'ETA', 'Amount', 'Status', 'Actions'].map((h) => (
                      <th key={h} className="text-left px-4 py-3 font-semibold text-navy-800 text-xs">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paginatedOrders.length === 0 ? (
                    <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-400">No orders yet. They will appear when retailers place orders.</td></tr>
                  ) : (
                    paginatedOrders.map((o) => (
                      <tr key={o.id} className="border-t border-gray-50 hover:bg-gray-50/50">
                        <td className="px-4 py-3 font-mono text-xs text-navy-800">#{String(o.id).slice(0, 8).toUpperCase()}</td>
                        <td className="px-4 py-3 text-navy-900 text-xs font-medium">{o.retailer?.company || o.retailer?.name || o.retailer?.email || '—'}</td>
                        <td className="px-4 py-3 text-gray-600 text-xs">{orderItemSummary(o)}</td>
                        <td className="px-4 py-3 text-gray-600 text-xs">{o.eta ? new Date(o.eta).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }) : 'TBD'}</td>
                        <td className="px-4 py-3 font-semibold text-navy-900 text-xs">₹{orderAmount(o).toLocaleString('en-IN')}</td>
                        <td className="px-4 py-3"><span className={`inline-block px-2 py-1 rounded text-[10px] font-semibold border ${STATUS_BADGE[o.status] || 'bg-gray-50 text-gray-600 border-gray-200'}`}>{STATUS_LABELS[o.status] || o.status}</span></td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <Link to="/orders" className="text-xs text-gold-600 hover:text-gold-700 font-medium">View</Link>
                            {o.status === 'new' && <button type="button" onClick={() => updateOrderStatus(o.id, 'accepted', o)} className="text-xs bg-gold-500 text-navy-900 px-2 py-1 rounded font-semibold hover:bg-gold-400">Accept</button>}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {totalOrderPages > 1 && (
              <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-end gap-1">
                <button type="button" onClick={() => setOrderPage((p) => Math.max(1, p - 1))} disabled={orderPage <= 1} className="p-2 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-50 disabled:pointer-events-none">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                </button>
                <span className="px-3 py-1 text-sm font-medium text-navy-900">{orderPage}</span>
                <button type="button" onClick={() => setOrderPage((p) => Math.min(totalOrderPages, p + 1))} disabled={orderPage >= totalOrderPages} className="p-2 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-50 disabled:pointer-events-none">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                </button>
                <button type="button" onClick={() => setOrderPage(totalOrderPages)} disabled={orderPage >= totalOrderPages} className="p-2 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-50 disabled:pointer-events-none">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" /></svg>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
