import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'

export default function DashboardPage() {
  const [stats, setStats] = useState({ users: 0, ordersToday: 0, ordersWeek: 0, ordersMonth: 0, revenueMonth: 0, pendingPayments: 0, newUsersToday: 0 })
  const [recentOrders, setRecentOrders] = useState([])
  const [lowStock, setLowStock] = useState([])
  const [goldRate, setGoldRate] = useState(null)
  const [activity, setActivity] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadAll()
  }, [])

  // Realtime: refresh dashboard when orders or gold rate change
  useEffect(() => {
    const channel = supabase
      .channel('admin-dashboard-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gold_rate' }, () => loadAll())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [])

  async function loadAll() {
    const now = new Date()
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()
    const weekStart = new Date(now)
    weekStart.setDate(weekStart.getDate() - 7)
    const weekStartStr = weekStart.toISOString()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()

    const [
      { count: users },
      { data: orders },
      { data: ordersMonth },
      { data: pendingOrders },
      { data: failedOrders },
      { data: newOrders },
      { data: profilesToday },
      { data: goldRow },
      { data: historyRows },
      { data: products },
    ] = await Promise.all([
      supabase.from('profiles').select('*', { count: 'exact', head: true }),
      supabase.from('orders').select('id, user_id, total_amount, status, payment_status, created_at, role_at_order').order('created_at', { ascending: false }).limit(15),
      supabase.from('orders').select('total_amount').gte('created_at', monthStart).in('status', ['new', 'accepted', 'in_production', 'shipped', 'delivered']),
      supabase.from('orders').select('id').eq('payment_status', 'pending'),
      supabase.from('orders').select('id').eq('payment_status', 'failed'),
      supabase.from('orders').select('id').eq('status', 'new'),
      supabase.from('profiles').select('id').gte('created_at', todayStart),
      supabase.from('gold_rate').select('rate_per_gm, updated_at').order('updated_at', { ascending: false }).limit(1).single(),
      supabase.from('gold_rate_history').select('rate_per_gm, updated_by, created_at').order('created_at', { ascending: false }).limit(5),
      supabase.from('products').select('id, name, stock_quantity, low_stock_threshold, wholesaler_id').not('stock_quantity', 'is', null),
    ])

    const ordersToday = (orders || []).filter((o) => o.created_at >= todayStart).length
    const ordersWeek = (orders || []).filter((o) => o.created_at >= weekStartStr).length
    const revenueMonth = (ordersMonth || []).reduce((s, o) => s + (Number(o.total_amount) || 0), 0)
    const pendingPayments = pendingOrders?.length ?? 0
    const newUsersToday = profilesToday?.length ?? 0

    const lowStockList = (products || []).filter((p) => p.low_stock_threshold != null && p.stock_quantity != null && p.stock_quantity <= p.low_stock_threshold).slice(0, 10)
    const alerts = {
      newOrders: newOrders?.length ?? 0,
      pendingPayments: pendingPayments,
      failedPayments: failedOrders?.length ?? 0,
      lowStockCount: lowStockList.length,
    }

    const profileIds = [...new Set((orders || []).map((o) => o.user_id))]
    const { data: profiles } = await supabase.from('profiles').select('id, email, name, company').in('id', profileIds)
    const profileMap = Object.fromEntries((profiles || []).map((p) => [p.id, p.company || p.name || p.email]))

    const historyWithEmail = await Promise.all(
      (historyRows || []).map(async (h) => {
        if (!h.updated_by) return { ...h, email: 'System' }
        const { data } = await supabase.from('profiles').select('email').eq('id', h.updated_by).single()
        return { ...h, email: data?.email || h.updated_by }
      })
    )

    setStats({ users: users ?? 0, ordersToday, ordersWeek, ordersMonth: ordersMonth?.length ?? 0, revenueMonth, pendingPayments, newUsersToday, alerts })
    setRecentOrders((orders || []).map((o) => ({ ...o, buyer: profileMap[o.user_id] || o.user_id })))
    setLowStock(lowStockList)
    setGoldRate(goldRow)
    setActivity(historyWithEmail)
    setLoading(false)
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-7 w-32 bg-slate-200 animate-pulse rounded" />
        <div className="h-12 bg-slate-200 animate-pulse rounded-lg max-w-xl" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white rounded-lg shadow border border-slate-200 p-4">
              <div className="h-4 w-20 bg-slate-200 animate-pulse rounded mb-2" />
              <div className="h-8 w-16 bg-slate-200 animate-pulse rounded" />
            </div>
          ))}
        </div>
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-white rounded-lg shadow border border-slate-200 p-4 h-64">
            <div className="h-5 w-28 bg-slate-200 animate-pulse rounded mb-4" />
            <div className="space-y-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-10 bg-slate-100 animate-pulse rounded" />
              ))}
            </div>
          </div>
          <div className="space-y-4">
            <div className="bg-white rounded-lg shadow border border-slate-200 p-4 h-32" />
            <div className="bg-white rounded-lg shadow border border-slate-200 p-4 h-32" />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-slate-800">Dashboard</h2>

      {/* Today's pulse */}
      <div className="bg-indigo-50 border border-indigo-100 rounded-lg px-4 py-3 text-sm text-indigo-800">
        <strong>Today&apos;s pulse:</strong> {stats.ordersToday} new orders · {stats.newUsersToday} new users · {stats.pendingPayments} pending payments
      </div>

      {/* Alerts / To review */}
      {(stats.alerts?.newOrders > 0 || stats.alerts?.pendingPayments > 0 || stats.alerts?.failedPayments > 0 || stats.alerts?.lowStockCount > 0) && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <h3 className="font-medium text-amber-900 mb-2">To review</h3>
          <ul className="text-sm text-amber-800 space-y-1">
            {stats.alerts.newOrders > 0 && <li><Link to="/orders?status=new" className="text-indigo-600 hover:underline">{stats.alerts.newOrders} new order(s) need attention</Link></li>}
            {stats.alerts.pendingPayments > 0 && <li><Link to="/payments" className="text-indigo-600 hover:underline">{stats.alerts.pendingPayments} pending payment(s)</Link></li>}
            {stats.alerts.failedPayments > 0 && <li><Link to="/payments" className="text-indigo-600 hover:underline">{stats.alerts.failedPayments} failed payment(s)</Link></li>}
            {stats.alerts.lowStockCount > 0 && <li><Link to="/products" className="text-indigo-600 hover:underline">{stats.alerts.lowStockCount} product(s) low on stock</Link></li>}
          </ul>
        </div>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Link to="/users" className="bg-white rounded-lg shadow p-4 border border-slate-200 hover:border-indigo-300">
          <p className="text-sm text-slate-500">Total users</p>
          <p className="text-2xl font-semibold text-slate-800">{stats.users}</p>
        </Link>
        <Link to="/orders" className="bg-white rounded-lg shadow p-4 border border-slate-200 hover:border-indigo-300">
          <p className="text-sm text-slate-500">Orders (this week)</p>
          <p className="text-2xl font-semibold text-slate-800">{stats.ordersWeek}</p>
        </Link>
        <Link to="/reports" className="bg-white rounded-lg shadow p-4 border border-slate-200 hover:border-indigo-300">
          <p className="text-sm text-slate-500">Revenue (this month)</p>
          <p className="text-2xl font-semibold text-slate-800">₹{Number(stats.revenueMonth).toLocaleString('en-IN')}</p>
        </Link>
        <div className="bg-white rounded-lg shadow p-4 border border-slate-200">
          <p className="text-sm text-slate-500">Gold rate (₹/gm)</p>
          <p className="text-2xl font-semibold text-slate-800">{goldRate?.rate_per_gm != null ? Number(goldRate.rate_per_gm).toLocaleString('en-IN') : '—'}</p>
          <p className="text-xs text-slate-400 mt-1">{goldRate?.updated_at ? new Date(goldRate.updated_at).toLocaleString() : ''}</p>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Recent orders */}
        <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex justify-between items-center">
            <h3 className="font-medium text-slate-800">Recent orders</h3>
            <Link to="/orders" className="text-sm text-indigo-600 hover:text-indigo-800">View all</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="text-left px-4 py-2 text-slate-600">Buyer</th>
                  <th className="text-left px-4 py-2 text-slate-600">Amount</th>
                  <th className="text-left px-4 py-2 text-slate-600">Status</th>
                  <th className="text-left px-4 py-2 text-slate-600">Date</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.slice(0, 8).map((o) => (
                  <tr key={o.id} className="border-t border-slate-100">
                    <td className="px-4 py-2 text-slate-800">{String(o.buyer).slice(0, 24)}</td>
                    <td className="px-4 py-2 text-slate-700">₹{Number(o.total_amount || 0).toLocaleString('en-IN')}</td>
                    <td className="px-4 py-2"><StatusBadge status={o.status} /></td>
                    <td className="px-4 py-2 text-slate-500">{o.created_at ? new Date(o.created_at).toLocaleDateString() : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {recentOrders.length === 0 && <p className="p-4 text-slate-500 text-sm">No orders yet.</p>}
        </div>

        {/* Low stock + Gold rate activity */}
        <div className="space-y-4">
          <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex justify-between items-center">
              <h3 className="font-medium text-slate-800">Low stock alerts</h3>
              {lowStock.length > 0 && <Link to="/products" className="text-sm text-indigo-600 hover:text-indigo-800">View products</Link>}
            </div>
            <div className="p-4">
              {lowStock.length === 0 ? (
                <p className="text-sm text-slate-500">No low stock products.</p>
              ) : (
                <ul className="text-sm space-y-1">
                  {lowStock.map((p) => (
                    <li key={p.id} className="text-slate-700">{p.name} — Stock: {p.stock_quantity}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex justify-between items-center">
              <h3 className="font-medium text-slate-800">Gold rate history</h3>
              <Link to="/gold-rate" className="text-sm text-indigo-600 hover:text-indigo-800">Edit rate</Link>
            </div>
            <ul className="p-4 space-y-2 text-sm">
              {activity.map((a, i) => (
                <li key={i} className="text-slate-600">
                  ₹{Number(a.rate_per_gm).toLocaleString('en-IN')}/gm by {a.email} · {a.created_at ? new Date(a.created_at).toLocaleString() : ''}
                </li>
              ))}
              {activity.length === 0 && <li className="text-slate-500">No history yet.</li>}
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}

function StatusBadge({ status }) {
  const styles = {
    new: 'bg-indigo-100 text-indigo-800',
    accepted: 'bg-blue-100 text-blue-800',
    rejected: 'bg-red-100 text-red-800',
    in_production: 'bg-amber-100 text-amber-800',
    shipped: 'bg-emerald-100 text-emerald-800',
    delivered: 'bg-emerald-200 text-emerald-900',
    cancelled: 'bg-red-100 text-red-800',
  }
  const labels = {
    new: 'New', accepted: 'Accepted', rejected: 'Rejected', in_production: 'In production', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled',
  }
  return (
    <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${styles[status] || 'bg-slate-100 text-slate-700'}`}>
      {labels[status] || status}
    </span>
  )
}
