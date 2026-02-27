import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'

export default function OrderConfirmation() {
  const { id } = useParams()
  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(true)

  async function loadOrder() {
    if (!id) return
    const { data } = await supabase
      .from('orders')
      .select(`
        *,
        retail_order_items(
          id,
          quantity,
          unit_price_at_order,
          product_name_snapshot,
          retail_product:retail_products(id, name, image_url)
        )
      `)
      .eq('id', id)
      .maybeSingle()
    setOrder(data)
    setLoading(false)
  }

  useEffect(() => {
    loadOrder()
  }, [id])

  useEffect(() => {
    if (!id) return
    const channel = supabase.channel(`customer-confirmation-${id}`).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${id}` }, () => loadOrder()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [id])

  if (loading) {
    return (
      <div className="p-6 flex justify-center">
        <div className="w-10 h-10 border-4 border-gold-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!order) {
    return (
      <div className="p-6 text-center">
        <p className="text-gray-600">Order not found.</p>
        <Link to="/orders" className="inline-block mt-4 text-gold-600 font-medium">View all orders</Link>
      </div>
    )
  }

  const total = order.retail_order_items?.reduce((sum, i) => sum + (i.unit_price_at_order * i.quantity), 0) || 0

  return (
    <div className="p-4 pb-8">
      <div className="text-center mb-6">
        <div className="w-20 h-20 mx-auto bg-green-100 rounded-full flex items-center justify-center mb-4">
          <svg className="w-10 h-10 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h1 className="text-2xl font-display font-bold text-navy-900 mb-2">Order Placed!</h1>
        <p className="text-gray-600">Thank you for your order</p>
      </div>

      <div className="bg-white rounded-2xl shadow-sm p-4 mb-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-sm text-gray-500">Order ID</p>
            <p className="font-mono font-medium text-navy-900">#{order.id.slice(0, 8).toUpperCase()}</p>
          </div>
          <span className="px-3 py-1 bg-blue-100 text-blue-700 text-sm font-medium rounded-full">
            Processing
          </span>
        </div>
        <p className="text-sm text-gray-500">
          Placed on {new Date(order.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
        </p>
      </div>

      <div className="bg-white rounded-2xl shadow-sm p-4 mb-4">
        <h2 className="font-semibold text-navy-900 mb-3">Items Ordered</h2>
        <div className="space-y-3">
          {order.retail_order_items?.map(item => (
            <div key={item.id} className="flex gap-3">
              {item.retail_product?.image_url ? (
                <img src={item.retail_product.image_url} alt="" className="w-14 h-14 object-cover rounded-lg" />
              ) : (
                <div className="w-14 h-14 bg-gray-100 rounded-lg flex items-center justify-center text-gray-400">
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                </div>
              )}
              <div className="flex-1">
                <p className="font-medium text-navy-900 text-sm">{item.product_name_snapshot || item.retail_product?.name}</p>
                <p className="text-xs text-gray-500">Qty: {item.quantity}</p>
              </div>
              <p className="font-semibold text-navy-900 text-sm">
                ₹{(item.unit_price_at_order * item.quantity).toLocaleString('en-IN')}
              </p>
            </div>
          ))}
        </div>
        <div className="border-t mt-3 pt-3 flex items-center justify-between">
          <span className="font-semibold text-navy-900">Total</span>
          <span className="text-xl font-bold text-gold-600">₹{total.toLocaleString('en-IN')}</span>
        </div>
      </div>

      {order.shipping_address && (
        <div className="bg-white rounded-2xl shadow-sm p-4 mb-4">
          <h2 className="font-semibold text-navy-900 mb-2">Delivery Address</h2>
          <p className="text-gray-700 text-sm">{order.shipping_address.line1}</p>
          {order.shipping_address.line2 && <p className="text-gray-700 text-sm">{order.shipping_address.line2}</p>}
          <p className="text-gray-700 text-sm">
            {order.shipping_address.city}, {order.shipping_address.state} {order.shipping_address.pincode}
          </p>
        </div>
      )}

      <div className="bg-blue-50 rounded-xl p-4 mb-6">
        <div className="flex items-center gap-2 mb-2">
          <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <p className="font-medium text-blue-800">What's Next?</p>
        </div>
        <p className="text-sm text-blue-700">
          You'll receive order updates via email. Track your order status anytime from the Orders section.
        </p>
      </div>

      <div className="flex gap-3">
        <Link 
          to={`/orders/${order.id}`}
          className="flex-1 py-3 border border-navy-800 text-navy-800 font-semibold rounded-xl text-center hover:bg-navy-50"
        >
          Track Order
        </Link>
        <Link 
          to="/"
          className="flex-1 py-3 bg-gold-500 text-navy-900 font-semibold rounded-xl text-center hover:bg-gold-400"
        >
          Continue Shopping
        </Link>
      </div>
    </div>
  )
}
