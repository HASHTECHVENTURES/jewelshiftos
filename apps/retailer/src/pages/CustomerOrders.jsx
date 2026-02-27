import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../context/ToastContext'
import { OrderCardSkeleton } from '../components/Skeleton'

const STATUS_LABELS = {
  new: { label: 'New', color: 'bg-blue-100 text-blue-700' },
  accepted: { label: 'Accepted', color: 'bg-green-100 text-green-700' },
  rejected: { label: 'Rejected', color: 'bg-red-100 text-red-700' },
  in_production: { label: 'Processing', color: 'bg-purple-100 text-purple-700' },
  shipped: { label: 'Shipped', color: 'bg-amber-100 text-amber-700' },
  delivered: { label: 'Delivered', color: 'bg-emerald-100 text-emerald-700' },
  cancelled: { label: 'Cancelled', color: 'bg-gray-100 text-gray-600' },
}

export default function CustomerOrders() {
  const { toast } = useToast()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [filterStatus, setFilterStatus] = useState('')
  const [search, setSearch] = useState('')
  const [showShipModal, setShowShipModal] = useState(false)
  const [shipForm, setShipForm] = useState({ tracking_number: '', carrier: '' })
  const [saving, setSaving] = useState(false)

  const loadOrders = useCallback(async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    
    const { data, error } = await supabase
      .from('orders')
      .select(`
        *,
        retail_order_items(
          id,
          quantity,
          unit_price_at_order,
          product_name_snapshot,
          retail_product:retail_products(id, name, image_url, category, karat, weight_grams)
        )
      `)
      .eq('retailer_id', user.id)
      .not('retail_order_items', 'is', null)
      .order('created_at', { ascending: false })
    
    if (!error && data) {
      // Fetch customer profiles separately to avoid FK ambiguity
      const customerIds = [...new Set(data.map(o => o.user_id).filter(Boolean))]
      let customerMap = {}
      if (customerIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, name, full_name, email, phone')
          .in('id', customerIds)
        if (profiles) {
          customerMap = Object.fromEntries(profiles.map(p => [p.id, p]))
        }
      }
      setOrders(data.map(o => ({
        ...o,
        customer: customerMap[o.user_id] || null,
      })))
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    loadOrders()
  }, [loadOrders])

  // Realtime: refresh when orders change (e.g. new B2C order or status update)
  useEffect(() => {
    const channel = supabase.channel('retailer-customer-orders-live').on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => loadOrders()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [loadOrders])

  async function updateStatus(orderId, newStatus) {
    setSaving(true)
    const updates = { status: newStatus }
    if (newStatus === 'delivered') updates.delivered_at = new Date().toISOString()
    
    const { error } = await supabase
      .from('orders')
      .update(updates)
      .eq('id', orderId)
    
    setSaving(false)
    if (error) {
      toast.error(error.message)
    } else {
      toast.success(`Order ${newStatus}`)
      loadOrders()
      if (selectedOrder?.id === orderId) {
        setSelectedOrder(prev => ({ ...prev, status: newStatus, ...updates }))
      }
    }
  }

  function openShipModal(order) {
    setSelectedOrder(order)
    setShipForm({ tracking_number: order.tracking_number || '', carrier: order.carrier || '' })
    setShowShipModal(true)
  }

  async function handleShip(e) {
    e.preventDefault()
    if (!selectedOrder) return
    
    setSaving(true)
    const { error } = await supabase
      .from('orders')
      .update({
        status: 'shipped',
        tracking_number: shipForm.tracking_number.trim() || null,
        carrier: shipForm.carrier.trim() || null,
        shipped_at: new Date().toISOString(),
      })
      .eq('id', selectedOrder.id)
    
    setSaving(false)
    if (error) {
      toast.error(error.message)
    } else {
      toast.success('Order marked as shipped')
      setShowShipModal(false)
      loadOrders()
    }
  }

  function formatDate(d) {
    if (!d) return '-'
    return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  }

  const filtered = orders.filter(o => {
    if (filterStatus && o.status !== filterStatus) return false
    if (search) {
      const q = search.toLowerCase()
      const matches = 
        o.id?.toLowerCase().includes(q) ||
        (o.customer?.full_name || o.customer?.name || '').toLowerCase().includes(q) ||
        (o.customer?.email || '').toLowerCase().includes(q)
      if (!matches) return false
    }
    return true
  })

  const stats = {
    new: orders.filter(o => o.status === 'new').length,
    processing: orders.filter(o => ['accepted', 'in_production'].includes(o.status)).length,
    shipped: orders.filter(o => o.status === 'shipped').length,
    delivered: orders.filter(o => o.status === 'delivered').length,
  }

  return (
    <div className="p-4">
      <h1 className="text-xl font-bold text-navy-900 mb-4">Customer Orders</h1>

      <div className="grid grid-cols-4 gap-3 mb-4">
        <div className="bg-blue-50 rounded-lg p-3 text-center">
          <p className="text-2xl font-bold text-blue-700">{stats.new}</p>
          <p className="text-xs text-blue-600">New</p>
        </div>
        <div className="bg-purple-50 rounded-lg p-3 text-center">
          <p className="text-2xl font-bold text-purple-700">{stats.processing}</p>
          <p className="text-xs text-purple-600">Processing</p>
        </div>
        <div className="bg-amber-50 rounded-lg p-3 text-center">
          <p className="text-2xl font-bold text-amber-700">{stats.shipped}</p>
          <p className="text-xs text-amber-600">Shipped</p>
        </div>
        <div className="bg-green-50 rounded-lg p-3 text-center">
          <p className="text-2xl font-bold text-green-700">{stats.delivered}</p>
          <p className="text-xs text-green-600">Delivered</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <input
          type="text"
          placeholder="Search by name or email..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
        />
        <select
          value={filterStatus}
          onChange={e => setFilterStatus(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
        >
          <option value="">All Statuses</option>
          {Object.entries(STATUS_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3, 4].map(i => <OrderCardSkeleton key={i} />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          {orders.length === 0 ? 'No customer orders yet.' : 'No orders match filters.'}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(order => {
            const statusInfo = STATUS_LABELS[order.status] || STATUS_LABELS.new
            const itemCount = order.retail_order_items?.length || 0
            const total = order.retail_order_items?.reduce((sum, i) => sum + ((i.unit_price_at_order || 0) * i.quantity), 0) || 0
            
            return (
              <div key={order.id} className="bg-white rounded-xl shadow-sm overflow-hidden">
                <div 
                  className="p-4 cursor-pointer"
                  onClick={() => setSelectedOrder(selectedOrder?.id === order.id ? null : order)}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-mono text-gray-500">#{order.id.slice(0, 8)}</span>
                    <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${statusInfo.color}`}>
                      {statusInfo.label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-navy-900">{order.customer?.full_name || order.customer?.name || 'Guest'}</p>
                      <p className="text-sm text-gray-600">{itemCount} item{itemCount !== 1 ? 's' : ''} • ₹{total.toLocaleString('en-IN')}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-gray-500">{formatDate(order.created_at)}</p>
                    </div>
                  </div>
                </div>

                {selectedOrder?.id === order.id && (
                  <div className="border-t bg-cream-50 p-4">
                    <div className="mb-3">
                      <p className="text-sm text-gray-600">
                        <span className="font-medium">Email:</span> {order.customer?.email || '-'}
                      </p>
                      <p className="text-sm text-gray-600">
                        <span className="font-medium">Phone:</span> {order.customer?.phone || '-'}
                      </p>
                      {order.shipping_address && (
                        <p className="text-sm text-gray-600 mt-1">
                          <span className="font-medium">Address:</span> {order.shipping_address.line1}, {order.shipping_address.city}
                        </p>
                      )}
                      {order.delivery_notes && (
                        <p className="text-sm text-gray-600 mt-1">
                          <span className="font-medium">Notes:</span> {order.delivery_notes}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2 mb-3">
                      {order.retail_order_items?.map(item => (
                        <div key={item.id} className="flex items-center gap-3 bg-white rounded-lg p-2">
                          {item.retail_product?.image_url ? (
                            <img src={item.retail_product.image_url} alt="" className="w-12 h-12 object-cover rounded" />
                          ) : (
                            <div className="w-12 h-12 bg-gray-100 rounded flex items-center justify-center text-gray-400">
                              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                              </svg>
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-navy-900 truncate">{item.retail_product?.name}</p>
                            <p className="text-xs text-gray-500">
                              {item.retail_product?.karat} • {item.retail_product?.weight_grams}g • Qty: {item.quantity}
                            </p>
                          </div>
                          <p className="font-semibold text-navy-900">₹{((item.unit_price_at_order || 0) * item.quantity).toLocaleString('en-IN')}</p>
                        </div>
                      ))}
                    </div>

                    {order.tracking_number && (
                      <div className="bg-amber-50 rounded-lg p-2 mb-3 text-sm">
                        <span className="font-medium">Tracking:</span> {order.carrier && `${order.carrier} - `}{order.tracking_number}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {order.status === 'new' && (
                        <>
                          <button
                            onClick={() => updateStatus(order.id, 'accepted')}
                            disabled={saving}
                            className="px-3 py-1.5 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 disabled:opacity-50"
                          >
                            Accept
                          </button>
                          <button
                            onClick={() => updateStatus(order.id, 'rejected')}
                            disabled={saving}
                            className="px-3 py-1.5 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700 disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {order.status === 'accepted' && (
                        <button
                          onClick={() => updateStatus(order.id, 'in_production')}
                          disabled={saving}
                          className="px-3 py-1.5 bg-purple-600 text-white text-sm font-medium rounded-lg hover:bg-purple-700 disabled:opacity-50"
                        >
                          Start Processing
                        </button>
                      )}
                      {['accepted', 'in_production'].includes(order.status) && (
                        <button
                          onClick={() => openShipModal(order)}
                          disabled={saving}
                          className="px-3 py-1.5 bg-amber-500 text-white text-sm font-medium rounded-lg hover:bg-amber-600 disabled:opacity-50"
                        >
                          Mark Shipped
                        </button>
                      )}
                      {order.status === 'shipped' && (
                        <button
                          onClick={() => updateStatus(order.id, 'delivered')}
                          disabled={saving}
                          className="px-3 py-1.5 bg-emerald-600 text-white text-sm font-medium rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                        >
                          Mark Delivered
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {showShipModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md p-6">
            <h2 className="text-lg font-bold text-navy-900 mb-4">Ship Order</h2>
            <form onSubmit={handleShip} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Carrier (optional)</label>
                <input
                  type="text"
                  value={shipForm.carrier}
                  onChange={e => setShipForm(f => ({ ...f, carrier: e.target.value }))}
                  placeholder="e.g. Blue Dart, DTDC, India Post"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tracking Number (optional)</label>
                <input
                  type="text"
                  value={shipForm.tracking_number}
                  onChange={e => setShipForm(f => ({ ...f, tracking_number: e.target.value }))}
                  placeholder="AWB / Tracking ID"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowShipModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 px-4 py-2 bg-amber-500 text-white font-semibold rounded-lg hover:bg-amber-600 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Mark Shipped'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
