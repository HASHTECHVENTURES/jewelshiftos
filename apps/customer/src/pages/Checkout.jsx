import { useState, useEffect, useCallback } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useCart } from '../context/CartContext'
import { useToast } from '../context/ToastContext'

export default function Checkout({ retailerId }) {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { items, clearCart, count } = useCart()
  const [placing, setPlacing] = useState(false)
  const [error, setError] = useState('')
  const [user, setUser] = useState(null)
  const [addresses, setAddresses] = useState([])
  const [selectedAddressId, setSelectedAddressId] = useState(null)
  const [deliveryNotes, setDeliveryNotes] = useState('')
  const [showAddAddress, setShowAddAddress] = useState(false)
  const [newAddress, setNewAddress] = useState({
    label: 'Home',
    line1: '',
    line2: '',
    city: '',
    state: '',
    pincode: '',
  })

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => setUser(user))
  }, [])

  const loadAddresses = useCallback(async () => {
    if (!user?.id) return
    const { data } = await supabase
      .from('addresses')
      .select('*')
      .eq('user_id', user.id)
      .order('is_default', { ascending: false })
    setAddresses(data ?? [])
    if (data?.length && !selectedAddressId) {
      const defaultAddr = data.find(a => a.is_default) || data[0]
      setSelectedAddressId(defaultAddr.id)
    }
  }, [user?.id, selectedAddressId])

  useEffect(() => {
    loadAddresses()
  }, [loadAddresses])

  const subtotal = items.reduce((s, i) => s + (i.unit_price || i.unit_price_at_order || 0) * (i.quantity || 0), 0)
  const selectedAddress = addresses.find(a => a.id === selectedAddressId)

  async function handleAddAddress(e) {
    e.preventDefault()
    if (!newAddress.line1.trim() || !newAddress.city.trim() || !newAddress.pincode.trim()) {
      toast.error('Please fill required fields')
      return
    }

    const { data, error: err } = await supabase
      .from('addresses')
      .insert({
        user_id: user.id,
        type: 'shipping',
        label: newAddress.label.trim() || 'Home',
        line1: newAddress.line1.trim(),
        line2: newAddress.line2.trim() || null,
        city: newAddress.city.trim(),
        state: newAddress.state.trim() || null,
        pincode: newAddress.pincode.trim(),
        is_default: addresses.length === 0,
      })
      .select()
      .single()

    if (err) {
      toast.error(err.message)
    } else {
      setAddresses(prev => [...prev, data])
      setSelectedAddressId(data.id)
      setShowAddAddress(false)
      setNewAddress({ label: 'Home', line1: '', line2: '', city: '', state: '', pincode: '' })
      toast.success('Address added')
    }
  }

  async function handlePlaceOrder(e) {
    e.preventDefault()
    if (!user || items.length === 0 || !retailerId) return
    
    if (!selectedAddress) {
      toast.error('Please add a delivery address')
      return
    }

    setError('')
    setPlacing(true)

    const shippingSnapshot = {
      label: selectedAddress.label,
      line1: selectedAddress.line1,
      line2: selectedAddress.line2,
      city: selectedAddress.city,
      state: selectedAddress.state,
      pincode: selectedAddress.pincode,
    }

    const { data: order, error: orderErr } = await supabase
      .from('orders')
      .insert({
        user_id: user.id,
        role_at_order: 'customer',
        retailer_id: retailerId,
        status: 'new',
        subtotal,
        total_amount: subtotal,
        currency: 'INR',
        payment_status: 'paid',
        payment_method: 'dummy',
        shipping_address: shippingSnapshot,
        delivery_notes: deliveryNotes.trim() || null,
      })
      .select('id')
      .single()

    if (orderErr || !order) {
      setError(orderErr?.message || 'Failed to create order.')
      setPlacing(false)
      return
    }

    const rows = items.map(i => ({
      order_id: order.id,
      retail_product_id: i.retail_product_id,
      quantity: i.quantity || 1,
      unit_price_at_order: i.unit_price || i.unit_price_at_order || 0,
      product_name_snapshot: i.product_name || i.name || 'Product',
    }))

    const { error: itemsErr } = await supabase.from('retail_order_items').insert(rows)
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
    navigate(`/order-confirmation/${order.id}`, { replace: true })
  }

  if (count === 0 && !placing) {
    return (
      <div className="p-6 text-center">
        <p className="text-gray-500">Your cart is empty.</p>
        <Link to="/" className="mt-4 inline-block text-gold-600 font-medium">Back to catalog</Link>
      </div>
    )
  }

  return (
    <div className="p-4 pb-8">
      <h1 className="text-xl font-display font-bold text-navy-900 mb-4">Checkout</h1>

      <div className="bg-white rounded-xl border border-gray-100 p-4 mb-4">
        <h2 className="font-semibold text-navy-900 mb-3">Delivery Address</h2>
        
        {addresses.length > 0 ? (
          <div className="space-y-2 mb-3">
            {addresses.map(a => (
              <label 
                key={a.id} 
                className={`block p-3 rounded-lg border-2 cursor-pointer transition-colors ${
                  selectedAddressId === a.id 
                    ? 'border-gold-500 bg-gold-50' 
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <div className="flex items-start gap-2">
                  <input 
                    type="radio" 
                    name="addr" 
                    checked={selectedAddressId === a.id} 
                    onChange={() => setSelectedAddressId(a.id)} 
                    className="mt-1" 
                  />
                  <div className="flex-1">
                    <p className="font-medium text-navy-900 text-sm">{a.label}</p>
                    <p className="text-xs text-gray-600">{a.line1}</p>
                    <p className="text-xs text-gray-600">{a.city}, {a.state} {a.pincode}</p>
                  </div>
                </div>
              </label>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-500 mb-3">No saved addresses. Add one below.</p>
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
              <select
                value={newAddress.label}
                onChange={e => setNewAddress(f => ({ ...f, label: e.target.value }))}
                className="col-span-2 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
              >
                <option value="Home">Home</option>
                <option value="Work">Work</option>
                <option value="Other">Other</option>
              </select>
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

      <div className="bg-white rounded-xl border border-gray-100 p-4 mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-2">Delivery Notes (optional)</label>
        <textarea
          rows={2}
          value={deliveryNotes}
          onChange={e => setDeliveryNotes(e.target.value)}
          placeholder="Any special instructions..."
          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
        />
      </div>

      <div className="bg-white rounded-xl border border-gray-100 p-4 mb-4">
        <h2 className="font-semibold text-navy-900 mb-3">Order Summary</h2>
        <div className="space-y-2 mb-3">
          {items.map(i => (
            <div key={i.retail_product_id} className="flex justify-between text-sm">
              <span className="text-gray-600">
                {i.retail_product?.name} × {i.quantity}
              </span>
              <span className="text-navy-900">
                ₹{((i.unit_price || i.unit_price_at_order || 0) * i.quantity).toLocaleString('en-IN')}
              </span>
            </div>
          ))}
        </div>
        {(() => {
          const totalDelivery = items.reduce((s, i) => s + (i.retail_product?.delivery_charge || 0), 0)
          const grandTotal = subtotal + totalDelivery
          return (
            <>
              <div className="border-t pt-2 space-y-1">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Subtotal</span>
                  <span className="text-navy-900">₹{subtotal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Delivery</span>
                  <span className={totalDelivery > 0 ? 'text-navy-900' : 'text-green-600'}>{totalDelivery > 0 ? `₹${totalDelivery.toLocaleString('en-IN')}` : 'Free'}</span>
                </div>
              </div>
              <div className="border-t mt-2 pt-2 flex justify-between">
                <span className="font-semibold text-navy-900">Total</span>
                <span className="text-xl font-bold text-gold-600">₹{grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
              </div>
            </>
          )
        })()}
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg mb-4">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      <button 
        onClick={handlePlaceOrder} 
        disabled={placing || !selectedAddress} 
        className="w-full py-3.5 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 font-semibold rounded-xl disabled:opacity-50"
      >
        {placing ? 'Placing order...' : `Place Order — ₹${subtotal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`}
      </button>

      <Link to="/cart" className="block mt-4 text-center text-sm text-gray-500 hover:text-navy-700">
        Back to cart
      </Link>
    </div>
  )
}
