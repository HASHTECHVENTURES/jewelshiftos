import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { getUnitPrice } from '../lib/pricing'
import { useCart } from '../context/CartContext'

export default function ProductDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [product, setProduct] = useState(null)
  const [wholesaler, setWholesaler] = useState(null)
  const [goldRate, setGoldRate] = useState(null)
  const [loading, setLoading] = useState(true)
  const [quantity, setQuantity] = useState(1)
  const { addItem } = useCart()

  useEffect(() => {
    if (!id) return
    load()
  }, [id])

  useEffect(() => {
    const channel = supabase.channel('retailer-product-detail-live').on('postgres_changes', { event: '*', schema: 'public', table: 'gold_rate' }, () => load()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [id])

  async function load() {
    const [prodRes, rateRes] = await Promise.all([
      supabase.from('products').select('*').eq('id', id).eq('status', 'published').maybeSingle(),
      supabase.from('gold_rate').select('*').order('updated_at', { ascending: false }).limit(1).maybeSingle(),
    ])
    const prod = prodRes.data
    setProduct(prod)
    setGoldRate(rateRes.data)

    if (prod?.wholesaler_id) {
      const { data: prof } = await supabase.from('profiles').select('id, company, name, phone, city, email').eq('id', prod.wholesaler_id).maybeSingle()
      setWholesaler(prof || null)
    } else {
      setWholesaler(null)
    }
    setLoading(false)
  }

  const ratePerGm = goldRate?.rate_per_gm ?? 0
  const unitPrice = product ? getUnitPrice(product, ratePerGm) : 0
  const total = unitPrice * quantity

  function handleAddToCart() {
    if (!product) return
    addItem(product, quantity, unitPrice)
    navigate('/cart')
  }

  if (loading) return (
    <div className="p-6 flex justify-center"><div className="w-10 h-10 border-4 border-gold-500 border-t-transparent rounded-full animate-spin" /></div>
  )
  if (!product) return (
    <div className="p-6 text-center text-gray-500">
      <p>Product not found.</p>
      <button onClick={() => navigate('/')} className="mt-4 text-gold-600 font-medium">Back to catalog</button>
    </div>
  )

  return (
    <div className="p-4 pb-8">
      <button type="button" onClick={() => navigate(-1)} className="flex items-center gap-2 text-gray-600 hover:text-navy-900 mb-4">
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
        Back
      </button>

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
        <div className="aspect-square bg-cream-200">
          {product.image_url ? (
            <img src={product.image_url} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-6xl text-gold-300 font-display">{product.category?.[0] || '?'}</div>
          )}
        </div>
        <div className="p-5">
          <h1 className="text-xl font-display font-bold text-navy-900">{product.name || product.sku}</h1>
          <p className="text-xs text-gray-500 mt-1">SKU: {product.sku}</p>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-gold-600">₹{unitPrice.toLocaleString('en-IN')}</span>
            <span className="text-sm text-gray-500">Live pricing</span>
          </div>
          <p className="text-xs text-gray-500 mt-2">Live Gold ₹{ratePerGm.toLocaleString('en-IN')}/g • Approx. {Number(product.net_weight_gm) || 0}g | {product.karat || '22K'}</p>
          {product.stones && <p className="text-sm text-gray-600 mt-2">Stones: {product.stones}</p>}

          <div className="mt-6 flex items-center gap-4">
            <span className="text-sm font-medium text-navy-700">Quantity</span>
            <div className="flex items-center border border-gray-200 rounded-xl overflow-hidden">
              <button type="button" onClick={() => setQuantity(q => Math.max(1, q - 1))} className="w-10 h-10 flex items-center justify-center bg-cream-100 text-navy-900 hover:bg-cream-200">−</button>
              <span className="w-12 text-center font-medium">{quantity}</span>
              <button type="button" onClick={() => setQuantity(q => q + 1)} className="w-10 h-10 flex items-center justify-center bg-cream-100 text-navy-900 hover:bg-cream-200">+</button>
            </div>
          </div>

          <div className="mt-6 flex gap-3">
            <button type="button" onClick={handleAddToCart} className="flex-1 py-3.5 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 font-semibold rounded-xl hover:shadow-lg hover:shadow-gold-400/25 transition-all">
              Add to cart — ₹{total.toLocaleString('en-IN')}
            </button>
          </div>

          {wholesaler && (
            <div className="mt-6 pt-5 border-t border-gray-100">
              <h3 className="text-sm font-semibold text-navy-800 uppercase tracking-wide mb-2">Wholesaler</h3>
              <p className="text-xs text-gray-500 uppercase tracking-wide mb-0.5">Wholesale company</p>
              <p className="font-medium text-navy-900">{wholesaler.company || wholesaler.name || '—'}</p>
              {wholesaler.name && wholesaler.name !== wholesaler.company && (
                <p className="text-sm text-gray-600 mt-0.5">Contact: {wholesaler.name}</p>
              )}
              {wholesaler.city && <p className="text-sm text-gray-600">{wholesaler.city}</p>}
              {wholesaler.phone && (
                <a href={`tel:${wholesaler.phone}`} className="text-gold-600 text-sm font-medium mt-1 inline-block">{wholesaler.phone}</a>
              )}
              {wholesaler.email && (
                <a href={`mailto:${wholesaler.email}`} className="text-gold-600 text-sm font-medium mt-0.5 inline-block">{wholesaler.email}</a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
