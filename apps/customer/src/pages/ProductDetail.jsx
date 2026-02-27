import { useEffect, useState, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useCart } from '../context/CartContext'
import { useWishlist } from '../context/WishlistContext'
import { useToast } from '../context/ToastContext'

export default function ProductDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { toast } = useToast()
  const [product, setProduct] = useState(null)
  const [goldRate, setGoldRate] = useState(null)
  const [loading, setLoading] = useState(true)
  const [quantity, setQuantity] = useState(1)
  const { addItem } = useCart()
  const { isInWishlist, toggleWishlist } = useWishlist()

  const loadData = useCallback(async () => {
    if (!id) return
    
    const [productRes, rateRes] = await Promise.all([
      supabase.from('retail_products').select('*').eq('id', id).eq('status', 'published').maybeSingle(),
      supabase.from('gold_rate').select('*').order('effective_date', { ascending: false }).limit(1).maybeSingle(),
    ])
    
    setProduct(productRes.data)
    setGoldRate(rateRes.data)
    setLoading(false)
  }, [id])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    const channel = supabase.channel(`customer-product-detail-live-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gold_rate' }, () => loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'retail_products', filter: `id=eq.${id}` }, () => loadData())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [loadData, id])

  function calcPrice() {
    if (!product) return null
    let base
    if (product.price != null && Number(product.price) > 0) {
      base = Number(product.price)
    } else if (!goldRate) {
      return 0
    } else {
      const rateKey = `rate_${product.karat?.toLowerCase().replace('k', 'k')}`
      const rate = goldRate[rateKey] || goldRate.rate_24k
      const goldValue = (product.weight_grams || 0) * rate
      const making = goldValue * ((product.making_charge_percent || 0) / 100)
      base = goldValue + making
    }
    const gst = base * ((product.gst_percent || 0) / 100)
    return base + gst
  }

  const unitPrice = calcPrice() ?? 0
  const total = unitPrice * quantity
  const inWishlist = product ? isInWishlist(product.id) : false

  async function handleWishlist() {
    if (!product) return
    const success = await toggleWishlist(product.id)
    if (success) {
      toast.success(inWishlist ? 'Removed from wishlist' : 'Added to wishlist')
    }
  }

  function handleAddToCart() {
    if (!product) return
    addItem({
      retail_product_id: product.id,
      retail_product: product,
      quantity,
      unit_price: unitPrice,
    })
    toast.success('Added to cart')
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
      <button 
        onClick={() => navigate(-1)} 
        className="flex items-center gap-1 text-gray-600 hover:text-navy-800 mb-3"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
        </svg>
        Back
      </button>

      <div className="bg-white rounded-2xl overflow-hidden border border-gray-100 shadow-sm">
        <div className="aspect-square bg-cream-200 relative">
          {product.image_url ? (
            <img src={product.image_url} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-400 text-6xl">◆</div>
          )}
          <button
            onClick={handleWishlist}
            className={`absolute top-3 right-3 w-10 h-10 rounded-full shadow-lg flex items-center justify-center transition-colors ${
              inWishlist ? 'bg-red-500 text-white' : 'bg-white text-gray-400 hover:text-red-500'
            }`}
          >
            <svg className="w-6 h-6" fill={inWishlist ? 'currentColor' : 'none'} stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
            </svg>
          </button>
        </div>
        <div className="p-4">
          <h1 className="text-xl font-display font-semibold text-navy-900">{product.name}</h1>
          <p className="text-gold-600 font-bold text-2xl mt-2">₹{unitPrice.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</p>
          {product.gst_percent > 0 && <p className="text-xs text-gray-400">incl. {product.gst_percent}% GST</p>}
          
          <div className="flex flex-wrap gap-2 mt-3">
            <span className="px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded-full">{product.category}</span>
            <span className="px-2 py-1 bg-gold-100 text-gold-700 text-xs rounded-full">{product.karat}</span>
            <span className="px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded-full">{product.weight_grams}g</span>
            {product.availability === 'on_demand' && (
              <span className="px-2 py-1 bg-blue-100 text-blue-700 text-xs rounded-full">Made to order{product.lead_days ? ` (${product.lead_days} days)` : ''}</span>
            )}
          </div>
          
          {product.delivery_charge > 0 ? (
            <p className="text-sm text-gray-500 mt-2">Delivery: ₹{product.delivery_charge.toLocaleString('en-IN')}</p>
          ) : (
            <p className="text-sm text-green-600 mt-2">Free delivery</p>
          )}
          
          {product.description && <p className="text-gray-600 text-sm mt-3">{product.description}</p>}
          
          <div className="flex items-center gap-2 mt-4">
            <span className="text-sm text-gray-600">Qty</span>
            <button 
              onClick={() => setQuantity(q => Math.max(1, q - 1))} 
              className="w-10 h-10 rounded-xl border border-gray-200 flex items-center justify-center hover:bg-gray-50"
            >
              −
            </button>
            <span className="w-8 text-center font-medium">{quantity}</span>
            <button 
              onClick={() => setQuantity(q => q + 1)} 
              className="w-10 h-10 rounded-xl border border-gray-200 flex items-center justify-center hover:bg-gray-50"
            >
              +
            </button>
            <span className="flex-1 text-right font-semibold text-navy-900">
              ₹{total.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </span>
          </div>
          
          <button 
            onClick={handleAddToCart} 
            className="mt-6 w-full py-3 bg-gold-500 text-navy-900 font-semibold rounded-xl hover:bg-gold-400 flex items-center justify-center gap-2"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            Add to Cart
          </button>
        </div>
      </div>
    </div>
  )
}
