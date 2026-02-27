import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { OrderCardSkeleton } from '../components/Skeleton'

const STATUS_LABELS = { new: 'New', accepted: 'Accepted', rejected: 'Rejected', in_production: 'In Production', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled' }
const STATUS_CLASS = { 
  new: 'bg-blue-50 text-blue-700', 
  accepted: 'bg-gold-50 text-gold-700', 
  rejected: 'bg-red-50 text-red-700',
  in_production: 'bg-purple-50 text-purple-700', 
  shipped: 'bg-emerald-50 text-emerald-700', 
  delivered: 'bg-green-50 text-green-700',
  cancelled: 'bg-gray-50 text-gray-600',
}

export default function Orders() {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [filterStatus, setFilterStatus] = useState('')

  useEffect(() => {
    load()
  }, [])

  // Realtime: refresh when orders change (e.g. status update from wholesaler)
  useEffect(() => {
    const channel = supabase.channel('retailer-my-orders-live').on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => load()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [])

  async function load() {
    const { data: { user } } = await supabase.auth.getUser()
    const { data } = await supabase
      .from('orders')
      .select('*, order_items(*, products(*))')
      .eq('user_id', user.id)
      .not('order_items', 'is', null)
      .order('created_at', { ascending: false })
    setOrders(data ?? [])
    setLoading(false)
  }

  if (loading) return (
    <div className="p-4 pb-8">
      <div className="h-7 w-32 bg-gray-200 animate-pulse rounded mb-4" />
      <div className="h-10 bg-gray-200 animate-pulse rounded-lg mb-4" />
      <div className="space-y-3">
        {[1, 2, 3, 4].map(i => (
          <OrderCardSkeleton key={i} />
        ))}
      </div>
    </div>
  )

  if (orders.length === 0) {
    return (
      <div className="p-6 text-center">
        <p className="text-gray-600">No orders yet.</p>
        <Link to="/" className="inline-block mt-4 text-gold-600 font-medium">Browse catalog</Link>
      </div>
    )
  }

  const filtered = filterStatus ? orders.filter(o => o.status === filterStatus) : orders

  return (
    <div className="p-4 pb-8">
      <h1 className="text-xl font-display font-bold text-navy-900 mb-4">Your Orders</h1>
      
      <select
        value={filterStatus}
        onChange={e => setFilterStatus(e.target.value)}
        className="w-full mb-4 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
      >
        <option value="">All Statuses</option>
        {Object.entries(STATUS_LABELS).map(([k, v]) => (
          <option key={k} value={k}>{v}</option>
        ))}
      </select>

      <div className="space-y-3">
        {filtered.map(o => {
          const total = o.order_items?.reduce((s, i) => s + (i.unit_price_at_order || 0) * (i.quantity || 0), 0) || 0
          const count = o.order_items?.length || 0
          return (
            <Link 
              key={o.id} 
              to={`/orders/${o.id}`}
              className="block bg-white rounded-2xl border border-gray-100 p-4 hover:border-gold-300 transition-colors"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-xs text-gray-500">#{o.id.slice(0, 8).toUpperCase()}</span>
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-semibold ${STATUS_CLASS[o.status] || 'bg-gray-50 text-gray-600'}`}>
                  {STATUS_LABELS[o.status] || o.status}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-navy-900 font-medium">{count} item{count !== 1 ? 's' : ''}</p>
                  <p className="text-gold-600 font-bold mt-0.5">₹{total.toLocaleString('en-IN')}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-gray-500">{new Date(o.created_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</p>
                  {o.tracking_number && (
                    <p className="text-xs text-emerald-600 mt-1">Tracking: {o.tracking_number}</p>
                  )}
                </div>
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
