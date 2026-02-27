import { useEffect, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

const STATUS_LABELS = { 
  new: 'New', 
  accepted: 'Accepted', 
  rejected: 'Rejected',
  in_production: 'In Production', 
  shipped: 'Shipped', 
  delivered: 'Delivered',
  cancelled: 'Cancelled',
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

const STATUS_STEPS = ['new', 'accepted', 'in_production', 'shipped', 'delivered']

export default function OrderDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    load()
  }, [id])

  useEffect(() => {
    if (!id) return
    const channel = supabase.channel(`retailer-order-${id}`).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${id}` }, () => load()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [id])

  async function load() {
    setLoading(true)
    const { data, error } = await supabase
      .from('orders')
      .select(`
        *,
        order_items(
          id,
          quantity,
          unit_price_at_order,
          product:products(id, name, image_url, category, karat, gross_weight_gm)
        )
      `)
      .eq('id', id)
      .maybeSingle()
    
    if (error || !data) {
      setLoading(false)
      return
    }

    if (data.order_items?.length > 0) {
      const productIds = data.order_items.map(i => i.product?.id).filter(Boolean)
      if (productIds.length > 0) {
        const { data: products } = await supabase
          .from('products')
          .select('id, wholesaler_id')
          .in('id', productIds)
          .limit(1)
        
        if (products?.[0]?.wholesaler_id) {
          const { data: wholesalerData } = await supabase
            .from('profiles')
            .select('id, company, name, phone')
            .eq('id', products[0].wholesaler_id)
            .maybeSingle()
          
          data.wholesaler = wholesalerData ? {
            company_name: wholesalerData.company || wholesalerData.name || '—',
            contact_name: wholesalerData.name,
            phone: wholesalerData.phone,
          } : null
        }
      }
    }

    setOrder(data)
    setLoading(false)
  }

  function formatDate(d) {
    if (!d) return '-'
    return new Date(d).toLocaleDateString('en-IN', { 
      day: 'numeric', 
      month: 'short', 
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  function getStatusIndex(status) {
    return STATUS_STEPS.indexOf(status)
  }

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
        <Link to="/orders" className="inline-block mt-4 text-gold-600 font-medium">Back to orders</Link>
      </div>
    )
  }

  const total = order.order_items?.reduce((s, i) => s + (i.unit_price_at_order || 0) * (i.quantity || 0), 0) || 0
  const currentStep = getStatusIndex(order.status)
  const isRejectedOrCancelled = ['rejected', 'cancelled'].includes(order.status)

  return (
    <div className="p-4 pb-8">
      <button 
        onClick={() => navigate('/orders')} 
        className="flex items-center gap-1 text-gray-600 hover:text-navy-800 mb-4"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
        </svg>
        Back to orders
      </button>

      <div className="bg-white rounded-2xl shadow-sm p-4 mb-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="font-mono text-sm text-gray-500">Order #{order.id.slice(0, 8).toUpperCase()}</p>
            <p className="text-xs text-gray-500 mt-1">{formatDate(order.created_at)}</p>
          </div>
          <span className={`px-3 py-1 rounded-full text-sm font-semibold ${STATUS_CLASS[order.status] || 'bg-gray-100 text-gray-600'}`}>
            {STATUS_LABELS[order.status] || order.status}
          </span>
        </div>

        {!isRejectedOrCancelled && (
          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              {STATUS_STEPS.map((step, idx) => {
                const isActive = idx <= currentStep
                const isCurrent = idx === currentStep
                return (
                  <div key={step} className="flex flex-col items-center flex-1">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                      isActive ? 'bg-gold-500 text-navy-900' : 'bg-gray-200 text-gray-500'
                    } ${isCurrent ? 'ring-2 ring-gold-300' : ''}`}>
                      {idx + 1}
                    </div>
                    <p className={`text-[10px] mt-1 text-center ${isActive ? 'text-navy-800 font-medium' : 'text-gray-400'}`}>
                      {STATUS_LABELS[step]}
                    </p>
                  </div>
                )
              })}
            </div>
            <div className="relative h-1 bg-gray-200 rounded-full mx-3">
              <div 
                className="absolute top-0 left-0 h-1 bg-gold-500 rounded-full transition-all"
                style={{ width: `${(currentStep / (STATUS_STEPS.length - 1)) * 100}%` }}
              />
            </div>
          </div>
        )}

        {order.rejection_reason && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4">
            <p className="text-sm font-medium text-red-800">Rejection Reason:</p>
            <p className="text-sm text-red-700">{order.rejection_reason}</p>
          </div>
        )}
      </div>

      {order.tracking_number && (
        <div className="bg-amber-50 rounded-xl p-4 mb-4">
          <div className="flex items-center gap-2 mb-2">
            <svg className="w-5 h-5 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1M5 17a2 2 0 104 0m-4 0a2 2 0 114 0m6 0a2 2 0 104 0m-4 0a2 2 0 114 0" />
            </svg>
            <p className="font-medium text-amber-800">Shipment Tracking</p>
          </div>
          {order.carrier && <p className="text-sm text-amber-700">Carrier: {order.carrier}</p>}
          <p className="text-sm text-amber-700">Tracking: {order.tracking_number}</p>
          {order.shipped_at && <p className="text-xs text-amber-600 mt-1">Shipped: {formatDate(order.shipped_at)}</p>}
          {order.delivered_at && <p className="text-xs text-green-600 mt-1">Delivered: {formatDate(order.delivered_at)}</p>}
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-sm p-4 mb-4">
        <h2 className="font-semibold text-navy-900 mb-3">Order Items</h2>
        <div className="space-y-3">
          {order.order_items?.map(item => (
            <div key={item.id} className="flex gap-3">
              {item.product?.image_url ? (
                <img src={item.product.image_url} alt="" className="w-16 h-16 object-cover rounded-lg" />
              ) : (
                <div className="w-16 h-16 bg-gray-100 rounded-lg flex items-center justify-center text-gray-400">
                  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="font-medium text-navy-900 truncate">{item.product?.name}</p>
                <p className="text-xs text-gray-500">
                  {item.product?.category} • {item.product?.karat} • {item.product?.gross_weight_gm}g
                </p>
                <p className="text-xs text-gray-500">Qty: {item.quantity}</p>
              </div>
              <div className="text-right">
                <p className="font-semibold text-navy-900">
                  ₹{(item.unit_price_at_order * item.quantity).toLocaleString('en-IN')}
                </p>
                <p className="text-xs text-gray-500">
                  ₹{item.unit_price_at_order?.toLocaleString('en-IN')} each
                </p>
              </div>
            </div>
          ))}
        </div>
        <div className="border-t mt-4 pt-3 flex items-center justify-between">
          <span className="font-semibold text-navy-900">Total</span>
          <span className="text-xl font-bold text-gold-600">₹{total.toLocaleString('en-IN')}</span>
        </div>
      </div>

      {order.wholesaler && (
        <div className="bg-white rounded-2xl shadow-sm p-4 mb-4">
          <h2 className="font-semibold text-navy-900 mb-2">Wholesaler</h2>
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-0.5">Wholesale company</p>
          <p className="text-gray-900 font-medium">{order.wholesaler.company_name}</p>
          {order.wholesaler.contact_name && order.wholesaler.contact_name !== order.wholesaler.company_name && (
            <p className="text-sm text-gray-600 mt-1">Contact: {order.wholesaler.contact_name}</p>
          )}
          {order.wholesaler.phone && (
            <a href={`tel:${order.wholesaler.phone}`} className="text-gold-600 text-sm mt-1 inline-block">
              {order.wholesaler.phone}
            </a>
          )}
        </div>
      )}

      {order.shipping_address && (
        <div className="bg-white rounded-2xl shadow-sm p-4 mb-4">
          <h2 className="font-semibold text-navy-900 mb-2">Shipping Address</h2>
          <p className="text-gray-700">{order.shipping_address.line1}</p>
          {order.shipping_address.line2 && <p className="text-gray-700">{order.shipping_address.line2}</p>}
          <p className="text-gray-700">
            {order.shipping_address.city}, {order.shipping_address.state} {order.shipping_address.pincode}
          </p>
        </div>
      )}

      {order.delivery_notes && (
        <div className="bg-white rounded-2xl shadow-sm p-4">
          <h2 className="font-semibold text-navy-900 mb-2">Delivery Notes</h2>
          <p className="text-gray-700">{order.delivery_notes}</p>
        </div>
      )}
    </div>
  )
}
