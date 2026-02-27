import { useState, useEffect, useCallback } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useCart } from '../context/CartContext'
import { useToast } from '../context/ToastContext'

export default function Checkout() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { items, clearCart, count } = useCart()
  const [placing, setPlacing] = useState(false)
  const [error, setError] = useState('')
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [priceLockMinutes, setPriceLockMinutes] = useState(10)
  const [addresses, setAddresses] = useState([])
  const [selectedAddressId, setSelectedAddressId] = useState(null)
  const [showAddAddress, setShowAddAddress] = useState(false)
  const [deliveryNotes, setDeliveryNotes] = useState('')
  const [poNumber, setPoNumber] = useState('')

  const [newAddress, setNewAddress] = useState({
    label: 'Business',
    line1: '',
    line2: '',
    city: '',
    state: '',
    pincode: '',
    is_default: false,
  })

  const loadData = useCallback(async () => {
    const { data: { user: u } } = await supabase.auth.getUser()
    if (!u) return
    setUser(u)

    const [profileRes, addressRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', u.id).maybeSingle(),
      supabase.from('addresses').select('*').eq('user_id', u.id).order('is_default', { ascending: false }),
    ])

    if (profileRes.data) setProfile(profileRes.data)
    if (addressRes.data) {
      setAddresses(addressRes.data)
      const defaultAddr = addressRes.data.find(a => a.is_default) || addressRes.data[0]
      if (defaultAddr) setSelectedAddressId(defaultAddr.id)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Price lock: from wholesaler(s) whose products are in cart (shortest wins)
  useEffect(() => {
    if (items.length === 0) {
      setPriceLockMinutes(10)
      return
    }
    const wholesalerIds = [...new Set(items.map(i => i.product?.wholesaler_id).filter(Boolean))]
    if (wholesalerIds.length === 0) {
      setPriceLockMinutes(10)
      return
    }
    supabase.from('profiles').select('id, price_lock_minutes').in('id', wholesalerIds).then(({ data }) => {
      const mins = (data || []).map(p => p.price_lock_minutes).filter(m => m != null && m > 0)
      setPriceLockMinutes(mins.length > 0 ? Math.min(...mins) : 10)
    })
  }, [items])

  const subtotal = items.reduce((s, i) => s + (i.unit_price_at_order || 0) * (i.quantity || 0), 0)

  async function handleAddAddress(e) {
    e.preventDefault()
    if (!newAddress.line1.trim() || !newAddress.city.trim() || !newAddress.pincode.trim()) {
      toast.error('Please fill required address fields')
      return
    }

    const { data, error: err } = await supabase
      .from('addresses')
      .insert({
        user_id: user.id,
        type: 'shipping',
        label: newAddress.label.trim() || 'Business',
        line1: newAddress.line1.trim(),
        line2: newAddress.line2.trim() || null,
        city: newAddress.city.trim(),
        state: newAddress.state.trim() || null,
        pincode: newAddress.pincode.trim(),
        is_default: newAddress.is_default,
      })
      .select()
      .single()

    if (err) {
      toast.error(err.message)
    } else {
      toast.success('Address added')
      setAddresses(prev => [...prev, data])
      setSelectedAddressId(data.id)
      setShowAddAddress(false)
      setNewAddress({ label: 'Business', line1: '', line2: '', city: '', state: '', pincode: '', is_default: false })
    }
  }

  async function handlePlaceOrder(e) {
    e.preventDefault()
    if (!user || items.length === 0) return
    
    const selectedAddr = addresses.find(a => a.id === selectedAddressId)
    if (!selectedAddr) {
      toast.error('Please select a shipping address')
      return
    }

    setError('')
    setPlacing(true)
    
    const { data: rateRow } = await supabase.from('gold_rate').select('rate_per_gm').order('updated_at', { ascending: false }).limit(1).maybeSingle()
    const goldRateAtOrder = rateRow?.rate_per_gm ?? 0

    const shippingAddress = {
      label: selectedAddr.label || selectedAddr.full_name || 'Address',
      line1: selectedAddr.line1,
      line2: selectedAddr.line2,
      city: selectedAddr.city,
      state: selectedAddr.state,
      pincode: selectedAddr.pincode,
    }

    const { data: order, error: orderErr } = await supabase.from('orders').insert({
      user_id: user.id,
      role_at_order: 'retailer',
      status: 'new',
      subtotal,
      total_amount: subtotal,
      currency: 'INR',
      payment_status: 'paid',
      payment_method: 'dummy',
      shipping_address: shippingAddress,
      delivery_notes: deliveryNotes.trim() || null,
      po_number: poNumber.trim() || null,
    }).select('id').single()

    if (orderErr || !order) {
      setError(orderErr?.message || 'Failed to create order.')
      setPlacing(false)
      return
    }

    const rows = items.map(i => ({
      order_id: order.id,
      product_id: i.product_id,
      quantity: i.quantity || 1,
      unit_price_at_order: i.unit_price_at_order || 0,
      gold_rate_at_order: goldRateAtOrder,
    }))

    const { error: itemsErr } = await supabase.from('order_items').insert(rows)
    if (itemsErr) {
      setError(itemsErr.message || 'Failed to add items.')
      setPlacing(false)
      return
    }

    // MVP dummy payment record
    await supabase.from('payments').insert({
      order_id: order.id,
      customer_id: user.id,
      amount: subtotal,
      payment_method: 'dummy',
      payment_status: 'completed',
      transaction_id: `dummy-${order.id.slice(0, 8)}-${Date.now()}`,
    })

    clearCart()
    setPlacing(false)
    toast.success('Order placed successfully!')
    navigate('/orders', { replace: true })
  }

  if (count === 0 && !placing) {
    return (
      <div className="p-6 text-center">
        <p className="text-gray-600">Your cart is empty.</p>
        <Link to="/" className="inline-block mt-4 text-gold-600 font-medium">Browse catalog</Link>
      </div>
    )
  }

  return (
    <div className="p-4 pb-8">
      <h1 className="text-xl font-display font-bold text-navy-900 mb-4">Checkout</h1>

      <div className="mb-4 py-2.5 px-4 bg-navy-900 rounded-xl text-center">
        <p className="text-gold-400 text-sm font-medium">Price locked for {priceLockMinutes} min</p>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-4 mb-4">
        <h2 className="font-semibold text-navy-900 mb-3">Shipping Address</h2>
        
        {addresses.length > 0 ? (
          <div className="space-y-2 mb-3">
            {addresses.map(addr => (
              <label 
                key={addr.id}
                className={`block p-3 rounded-lg border-2 cursor-pointer transition-colors ${
                  selectedAddressId === addr.id 
                    ? 'border-gold-500 bg-gold-50' 
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="address"
                    checked={selectedAddressId === addr.id}
                    onChange={() => setSelectedAddressId(addr.id)}
                    className="mt-1"
                  />
                  <div className="flex-1">
                    <p className="font-medium text-navy-900">{addr.label || addr.full_name || 'Address'}</p>
                    <p className="text-sm text-gray-600">{addr.line1}</p>
                    {addr.line2 && <p className="text-sm text-gray-600">{addr.line2}</p>}
                    <p className="text-sm text-gray-600">{addr.city}, {addr.state} {addr.pincode}</p>
                  </div>
                </div>
              </label>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-500 mb-3">No addresses saved. Add one below.</p>
        )}

        {!showAddAddress ? (
          <button
            onClick={() => setShowAddAddress(true)}
            className="text-sm text-gold-600 font-medium hover:text-gold-700"
          >
            + Add new address
          </button>
        ) : (
          <form onSubmit={handleAddAddress} className="space-y-3 p-3 bg-cream-50 rounded-lg">
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Label (e.g. Business)"
                value={newAddress.label}
                onChange={e => setNewAddress(f => ({ ...f, label: e.target.value }))}
                className="col-span-2 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
              />
              <input
                type="text"
                placeholder="Address Line 1 *"
                value={newAddress.line1}
                onChange={e => setNewAddress(f => ({ ...f, line1: e.target.value }))}
                className="col-span-2 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                required
              />
              <input
                type="text"
                placeholder="Address Line 2"
                value={newAddress.line2}
                onChange={e => setNewAddress(f => ({ ...f, line2: e.target.value }))}
                className="col-span-2 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
              />
              <input
                type="text"
                placeholder="City *"
                value={newAddress.city}
                onChange={e => setNewAddress(f => ({ ...f, city: e.target.value }))}
                className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                required
              />
              <input
                type="text"
                placeholder="State"
                value={newAddress.state}
                onChange={e => setNewAddress(f => ({ ...f, state: e.target.value }))}
                className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
              />
              <input
                type="text"
                placeholder="Pincode *"
                value={newAddress.pincode}
                onChange={e => setNewAddress(f => ({ ...f, pincode: e.target.value }))}
                className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                required
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowAddAddress(false)}
                className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 px-3 py-2 text-sm bg-gold-500 text-navy-900 font-semibold rounded-lg hover:bg-gold-400"
              >
                Add
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-4 mb-4">
        <h2 className="font-semibold text-navy-900 mb-3">Order Details</h2>
        <div className="space-y-3">
          <div>
            <label className="block text-sm text-gray-600 mb-1">PO Number (optional)</label>
            <input
              type="text"
              value={poNumber}
              onChange={e => setPoNumber(e.target.value)}
              placeholder="Your purchase order number"
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
            />
          </div>
          <div>
            <label className="block text-sm text-gray-600 mb-1">Delivery Notes (optional)</label>
            <textarea
              rows={2}
              value={deliveryNotes}
              onChange={e => setDeliveryNotes(e.target.value)}
              placeholder="Special instructions for delivery..."
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
            />
          </div>
        </div>
      </div>

      <div className="space-y-3 mb-6">
        {items.map(i => {
          const product = i.product || {}
          const lineTotal = (i.unit_price_at_order || 0) * (i.quantity || 0)
          return (
            <div key={i.product_id} className="bg-white rounded-xl border border-gray-100 p-3 flex gap-3">
              <div className="w-14 h-14 rounded-lg bg-cream-200 flex-shrink-0 overflow-hidden">
                {product.image_url ? <img src={product.image_url} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-gold-400 text-lg">{product.category?.[0] || '?'}</div>}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-navy-900 text-sm truncate">{product.name || product.sku}</p>
                <p className="text-xs text-gray-500">Qty: {i.quantity} × ₹{(i.unit_price_at_order || 0).toLocaleString('en-IN')}</p>
              </div>
              <p className="font-semibold text-navy-900 text-sm">₹{lineTotal.toLocaleString('en-IN')}</p>
            </div>
          )
        })}
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-5 mb-6">
        <div className="flex justify-between text-sm mb-2">
          <span className="text-gray-600">Subtotal</span>
          <span className="font-semibold text-navy-900">₹{subtotal.toLocaleString('en-IN')}</span>
        </div>
        <p className="text-xs text-gray-500 mt-2">Delivery & GST as applicable.</p>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-4 mb-6">
        <h2 className="font-semibold text-navy-900 mb-3">Payment</h2>
        <div className="flex items-center gap-3 p-3 rounded-xl border-2 border-gold-200 bg-gold-50/50">
          <span className="text-gold-600 font-medium">Dummy payment</span>
          <span className="text-xs text-gray-500">Order will be recorded; no real charge.</span>
        </div>
      </div>

      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      <button 
        type="button" 
        onClick={handlePlaceOrder} 
        disabled={placing || !selectedAddressId} 
        className="w-full py-3.5 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 font-semibold rounded-xl disabled:opacity-50"
      >
        {placing ? 'Placing order...' : `Place order — ₹${subtotal.toLocaleString('en-IN')}`}
      </button>

      <Link to="/cart" className="block mt-4 text-center text-sm text-gray-500 hover:text-navy-700">Back to cart</Link>
    </div>
  )
}
