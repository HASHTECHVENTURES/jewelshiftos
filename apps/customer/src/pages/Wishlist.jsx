import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useWishlist } from '../context/WishlistContext'
import { useCart } from '../context/CartContext'
import { useToast } from '../context/ToastContext'
import { ProductCardSkeleton } from '../components/Skeleton'

export default function Wishlist() {
  const { toast } = useToast()
  const { wishlist, removeFromWishlist } = useWishlist()
  const { addItem } = useCart()
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [goldRate, setGoldRate] = useState(null)

  const loadProducts = useCallback(async () => {
    if (wishlist.length === 0) {
      setProducts([])
      setLoading(false)
      return
    }

    setLoading(true)
    const [productsRes, rateRes] = await Promise.all([
      supabase
        .from('retail_products')
        .select('*')
        .in('id', wishlist)
        .eq('status', 'published'),
      supabase
        .from('gold_rate')
        .select('*')
        .order('effective_date', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ])

    if (productsRes.data) setProducts(productsRes.data)
    if (rateRes.data) setGoldRate(rateRes.data)
    setLoading(false)
  }, [wishlist])

  useEffect(() => {
    loadProducts()
  }, [loadProducts])

  useEffect(() => {
    const channel = supabase.channel('customer-wishlist-live').on('postgres_changes', { event: '*', schema: 'public', table: 'gold_rate' }, () => loadProducts()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [loadProducts])

  function calcPrice(p) {
    if (p.price != null && Number(p.price) > 0) return Number(p.price)
    if (!goldRate) return null
    const rateKey = `rate_${p.karat?.toLowerCase().replace('k', 'k')}`
    const rate = goldRate[rateKey] || goldRate.rate_24k
    const goldValue = (p.weight_grams || 0) * rate
    const making = goldValue * ((p.making_charge_percent || 0) / 100)
    return goldValue + making
  }

  async function handleRemove(productId) {
    const success = await removeFromWishlist(productId)
    if (success) {
      toast.success('Removed from wishlist')
      setProducts(prev => prev.filter(p => p.id !== productId))
    }
  }

  function handleAddToCart(product) {
    const price = calcPrice(product)
    if (!price) {
      toast.error('Could not calculate price')
      return
    }

    addItem({
      retail_product_id: product.id,
      retail_product: product,
      quantity: 1,
      unit_price: price,
    })
    toast.success('Added to cart')
  }

  if (loading) {
    return (
      <div className="p-4 pb-8">
        <div className="h-7 w-36 bg-gray-200 animate-pulse rounded mb-4" />
        <div className="grid grid-cols-2 gap-3">
          {[1, 2, 3, 4].map(i => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      </div>
    )
  }

  if (wishlist.length === 0) {
    return (
      <div className="p-6 text-center">
        <div className="w-16 h-16 mx-auto mb-4 bg-red-50 rounded-full flex items-center justify-center">
          <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-navy-900 mb-2">Your wishlist is empty</h2>
        <p className="text-gray-600 mb-4">Save items you love by tapping the heart icon</p>
        <Link to="/" className="inline-block px-6 py-2 bg-gold-500 text-navy-900 font-semibold rounded-lg hover:bg-gold-400">
          Browse Products
        </Link>
      </div>
    )
  }

  return (
    <div className="p-4 pb-8">
      <h1 className="text-xl font-display font-bold text-navy-900 mb-4">
        My Wishlist ({products.length})
      </h1>

      <div className="grid grid-cols-2 gap-3">
        {products.map(product => {
          const price = calcPrice(product)
          return (
            <div key={product.id} className="bg-white rounded-xl shadow-sm overflow-hidden">
              <Link to={`/product/${product.id}`} className="block">
                <div className="aspect-square bg-gray-100 relative">
                  {product.image_url ? (
                    <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-400">
                      <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                    </div>
                  )}
                  <button
                    onClick={(e) => {
                      e.preventDefault()
                      handleRemove(product.id)
                    }}
                    className="absolute top-2 right-2 w-8 h-8 bg-white rounded-full shadow flex items-center justify-center text-red-500 hover:bg-red-50"
                  >
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                    </svg>
                  </button>
                </div>
              </Link>
              <div className="p-3">
                <Link to={`/product/${product.id}`}>
                  <h3 className="font-medium text-navy-900 text-sm truncate">{product.name}</h3>
                  <p className="text-xs text-gray-500">{product.karat} • {product.weight_grams}g</p>
                  {price && (
                    <p className="mt-1 text-gold-600 font-bold">
                      ₹{price.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </p>
                  )}
                </Link>
                <button
                  onClick={() => handleAddToCart(product)}
                  className="w-full mt-2 py-1.5 bg-navy-800 text-white text-xs font-semibold rounded-lg hover:bg-navy-700"
                >
                  Add to Cart
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
