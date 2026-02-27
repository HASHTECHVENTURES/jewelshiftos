import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useCart } from '../context/CartContext'
import { useWishlist } from '../context/WishlistContext'
import { useToast } from '../context/ToastContext'
import { ProductCardSkeleton } from '../components/Skeleton'

const CATEGORIES = ['All', 'Ring', 'Earrings', 'Necklace', 'Bracelet', 'Pendant', 'Bangle', 'Chain', 'Other']

export default function Catalog({ retailerId, storeProfile }) {
  const { toast } = useToast()
  const [products, setProducts] = useState([])
  const [goldRate, setGoldRate] = useState(null)
  const [loading, setLoading] = useState(true)
  const [category, setCategory] = useState('All')
  const [search, setSearch] = useState('')
  const { addItem } = useCart()
  const { isInWishlist, toggleWishlist } = useWishlist()

  const load = useCallback(async () => {
    if (!retailerId) {
      setProducts([])
      setLoading(false)
      return
    }
    const [productsRes, rateRes] = await Promise.all([
      supabase
        .from('retail_products')
        .select('*')
        .eq('retailer_id', retailerId)
        .eq('status', 'published')
        .order('created_at', { ascending: false }),
      supabase
        .from('gold_rate')
        .select('*')
        .order('effective_date', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ])
    setProducts(productsRes.data ?? [])
    setGoldRate(rateRes.data)
    setLoading(false)
  }, [retailerId])

  useEffect(() => {
    load()
  }, [load])

  // Realtime: refresh products when retailer adds/updates products or gold rate changes
  useEffect(() => {
    const channel = supabase.channel('customer-catalog-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gold_rate' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'retail_products', filter: `retailer_id=eq.${retailerId}` }, () => load())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [load, retailerId])

  function calcPrice(p) {
    let base
    if (p.price != null && Number(p.price) > 0) {
      base = Number(p.price)
    } else if (!goldRate) {
      return 0
    } else {
      const rateKey = `rate_${p.karat?.toLowerCase().replace('k', 'k')}`
      const rate = goldRate[rateKey] || goldRate.rate_24k
      const goldValue = (p.weight_grams || 0) * rate
      const making = goldValue * ((p.making_charge_percent || 0) / 100)
      base = goldValue + making
    }
    const gst = base * ((p.gst_percent || 0) / 100)
    return base + gst
  }

  const filtered = products.filter(p => {
    if (category !== 'All' && p.category !== category) return false
    if (search && !(p.name || '').toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  function handleAdd(e, product) {
    e.preventDefault()
    e.stopPropagation()
    const price = calcPrice(product)
    addItem({
      retail_product_id: product.id,
      retail_product: product,
      quantity: 1,
      unit_price: price,
    })
    toast.success('Added to cart')
  }

  async function handleWishlist(e, productId) {
    e.preventDefault()
    e.stopPropagation()
    const success = await toggleWishlist(productId)
    if (success) {
      toast.success(isInWishlist(productId) ? 'Removed from wishlist' : 'Added to wishlist')
    }
  }

  if (!retailerId) {
    return (
      <div className="p-6 text-center text-gray-500">
        <p className="font-medium">No store selected</p>
        <p className="text-sm mt-2">Please go back and select a store.</p>
      </div>
    )
  }

  if (loading) return (
    <div className="p-4 pb-6">
      <div className="h-12 bg-gray-200 animate-pulse rounded-xl mb-4" />
      <div className="flex gap-2 overflow-x-auto pb-2 mb-4 -mx-4 px-4">
        {[1, 2, 3, 4, 5].map(i => (
          <div key={i} className="h-9 w-20 bg-gray-200 animate-pulse rounded-xl flex-shrink-0" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {[1, 2, 3, 4, 5, 6].map(i => (
          <ProductCardSkeleton key={i} />
        ))}
      </div>
    </div>
  )

  return (
    <div className="p-4 pb-6">
      {storeProfile?.store_banner_url && (
        <div className="rounded-2xl overflow-hidden mb-4 -mx-1">
          <img src={storeProfile.store_banner_url} alt="" className="w-full h-36 object-cover" />
        </div>
      )}
      {storeProfile?.store_description && (
        <p className="text-sm text-gray-600 mb-4 px-1">{storeProfile.store_description}</p>
      )}

      <div className="relative mb-4">
        <input 
          type="text" 
          value={search} 
          onChange={e => setSearch(e.target.value)} 
          placeholder="Search jewellery..." 
          className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-gold-400 focus:outline-none" 
        />
        <svg className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-2 mb-4 -mx-4 px-4 scrollbar-hide">
        {CATEGORIES.map(c => (
          <button 
            key={c} 
            onClick={() => setCategory(c)} 
            className={`px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${
              category === c 
                ? 'bg-gold-500 text-navy-900' 
                : 'bg-white border border-gray-200 text-gray-600 hover:border-gold-300'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          {products.length === 0 ? 'No products yet. Check back soon.' : 'No products match your search.'}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {filtered.map(p => {
            const price = calcPrice(p)
            const inWishlist = isInWishlist(p.id)
            return (
              <Link 
                key={p.id} 
                to={`/product/${p.id}`} 
                className="bg-white rounded-xl border border-gray-100 overflow-hidden shadow-sm hover:shadow-md transition-shadow"
              >
                <div className="aspect-square bg-cream-200 relative">
                  {p.image_url ? (
                    <img src={p.image_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-400 text-4xl">◆</div>
                  )}
                  <button
                    onClick={(e) => handleWishlist(e, p.id)}
                    className={`absolute top-2 right-2 w-8 h-8 rounded-full shadow flex items-center justify-center transition-colors ${
                      inWishlist ? 'bg-red-500 text-white' : 'bg-white text-gray-400 hover:text-red-500'
                    }`}
                  >
                    <svg className="w-4 h-4" fill={inWishlist ? 'currentColor' : 'none'} stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                    </svg>
                  </button>
                  {p.stock_quantity !== null && p.stock_quantity < 5 && p.stock_quantity > 0 && (
                    <span className="absolute bottom-2 left-2 px-2 py-0.5 bg-red-500 text-white text-[10px] font-medium rounded">
                      Only {p.stock_quantity} left
                    </span>
                  )}
                </div>
                <div className="p-3">
                  <p className="font-medium text-navy-900 text-sm line-clamp-1">{p.name}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{p.karat} • {p.weight_grams}g</p>
                  <p className="text-gold-600 font-bold mt-1">₹{price.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</p>
                  {p.gst_percent > 0 && <p className="text-[10px] text-gray-400">incl. {p.gst_percent}% GST</p>}
                  {p.delivery_charge > 0 && <p className="text-[10px] text-green-600">+ ₹{p.delivery_charge} delivery</p>}
                  {p.delivery_charge == null || p.delivery_charge === 0 ? <p className="text-[10px] text-green-600">Free delivery</p> : null}
                  <button 
                    onClick={e => handleAdd(e, p)} 
                    className="mt-2 w-full py-2 bg-navy-800 text-white text-xs font-semibold rounded-lg hover:bg-navy-700 transition-colors"
                  >
                    Add to Cart
                  </button>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
