import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { OrderCardSkeleton } from '../components/Skeleton'

const STATUS_LABELS = { 
  new: 'Order Placed', 
  accepted: 'Confirmed', 
  rejected: 'Cancelled',
  in_production: 'Processing', 
  shipped: 'Shipped', 
  delivered: 'Delivered', 
  cancelled: 'Cancelled'
}

const STATUS_CLASS = {
  new: 'bg-blue-100 text-blue-700',
  accepted: 'bg-gold-100 text-gold-700',
  rejected: 'bg-red-100 text-red-700',
  in_production: 'bg-purple-100 text-purple-700',
  shipped: 'bg-amber-100 text-amber-700',
  delivered: 'bg-green-100 text-green-700',
  cancelled: 'bg-gray-100 text-gray-600',
}

export default function Orders() {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [filterStatus, setFilterStatus] = useState('')

  useEffect(() => {
    load()
  }, [])

  // Realtime: refresh when orders change (e.g. status update from retailer)
  useEffect(() => {
    const channel = supabase.channel('customer-orders-live').on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => load()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [])

  async function load() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return setLoading(false)
    const { data } = await supabase
      .from('orders')
      .select('*, retail_order_items(*, retail_product:retail_products(id, name, image_url))')
      .eq('user_id', user.id)
      .not('retailer_id', 'is', null)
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
        <div className="w-16 h-16 mx-auto mb-4 bg-gray-100 rounded-full flex items-center justify-center">
          <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-navy-900 mb-2">No orders yet</h2>
        <p className="text-gray-500 mb-4">When you place orders, they'll appear here</p>
        <Link to="/" className="inline-block px-6 py-2 bg-gold-500 text-navy-900 font-semibold rounded-lg hover:bg-gold-400">
          Start Shopping
        </Link>
      </div>
    )
  }

  const filtered = filterStatus ? orders.filter(o => o.status === filterStatus) : orders

  return (
    <div className="p-4 pb-8">
      <h1 className="text-xl font-display font-bold text-navy-900 mb-4">My Orders</h1>
      
      <select
        value={filterStatus}
        onChange={e => setFilterStatus(e.target.value)}
        className="w-full mb-4 px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
      >
        <option value="">All Orders</option>
        {Object.entries(STATUS_LABELS).map(([k, v]) => (
          <option key={k} value={k}>{v}</option>
        ))}
      </select>

      <div className="space-y-3">
        {filtered.map(o => {
          const total = o.retail_order_items?.reduce((s, i) => s + (i.unit_price_at_order || 0) * (i.quantity || 0), 0) ?? 0
          const itemCount = o.retail_order_items?.length ?? 0
          const firstItem = o.retail_order_items?.[0]
          const statusInfo = STATUS_CLASS[o.status] || 'bg-gray-100 text-gray-600'
          
          return (
            <Link 
              key={o.id} 
              to={`/orders/${o.id}`}
              className="block bg-white rounded-xl border border-gray-100 p-4 hover:border-gold-300 transition-colors"
            >
              <div className="flex justify-between items-start mb-2">
                <div>
                  <p className="font-mono text-xs text-gray-500">#{o.id?.slice(0, 8).toUpperCase()}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {new Date(o.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                </div>
                <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusInfo}`}>
                  {STATUS_LABELS[o.status] || o.status}
                </span>
              </div>
              
              <div className="flex items-center gap-3">
                {firstItem?.retail_product?.image_url ? (
                  <img 
                    src={firstItem.retail_product.image_url} 
                    alt="" 
                    className="w-14 h-14 object-cover rounded-lg"
                  />
                ) : (
                  <div className="w-14 h-14 bg-gray-100 rounded-lg flex items-center justify-center text-gray-400">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </div>
                )}
                <div className="flex-1">
                  <p className="font-medium text-navy-900 text-sm">
                    {itemCount} item{itemCount !== 1 ? 's' : ''}
                  </p>
                  <p className="text-gold-600 font-bold">₹{total.toLocaleString('en-IN')}</p>
                </div>
                <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
              
              {o.tracking_number && (
                <div className="mt-2 pt-2 border-t">
                  <p className="text-xs text-emerald-600 flex items-center gap-1">
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    Tracking: {o.tracking_number}
                  </p>
                </div>
              )}
            </Link>
          )
        })}
      </div>
    </div>
  )
}
