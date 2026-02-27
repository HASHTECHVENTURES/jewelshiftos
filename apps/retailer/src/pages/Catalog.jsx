import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { getUnitPrice } from '../lib/pricing'
import { useCart } from '../context/CartContext'
import { useToast } from '../context/ToastContext'
import { ProductCardSkeleton } from '../components/Skeleton'

const CATEGORIES = ['All', 'Ring', 'Earrings', 'Necklace', 'Bracelet', 'Pendant', 'Bangle', 'Chain', 'Other']

export default function Catalog() {
  const [products, setProducts] = useState([])
  const [wholesalers, setWholesalers] = useState({})
  const [goldRate, setGoldRate] = useState(null)
  const [loading, setLoading] = useState(true)
  const [category, setCategory] = useState('All')
  const [search, setSearch] = useState('')
  const { addItem } = useCart()
  const { toast } = useToast()

  useEffect(() => {
    load()
  }, [])

  // Realtime: refresh products and gold rate when rate changes (price lock reflects)
  useEffect(() => {
    const channel = supabase
      .channel('retailer-catalog-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gold_rate' }, () => load())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [])

  async function load() {
    const [productsRes, rateRes] = await Promise.all([
      supabase.from('products').select('*').eq('status', 'published').order('created_at', { ascending: false }),
      supabase.from('gold_rate').select('*').order('updated_at', { ascending: false }).limit(1).maybeSingle(),
    ])
    const list = productsRes.data ?? []
    setGoldRate(rateRes.data)

    const wholesalerIds = [...new Set(list.map(p => p.wholesaler_id).filter(Boolean))]
    if (wholesalerIds.length > 0) {
      const { data: profs } = await supabase.from('profiles').select('id, company, name, phone, city').in('id', wholesalerIds)
      setWholesalers(Object.fromEntries((profs ?? []).map(w => [w.id, w])))
    } else {
      setWholesalers({})
    }
    setProducts(list)
    setLoading(false)
  }

  const ratePerGm = goldRate?.rate_per_gm ?? 0
  const searchLower = (search || '').trim().toLowerCase()
  // Stronger search: multi-word + more fields. Words (2+ chars) must all match somewhere.
  const searchWords = searchLower ? searchLower.split(/\s+/).filter(Boolean) : []
  const filtered = products.filter(p => {
    if (category !== 'All' && p.category !== category) return false
    if (searchWords.length === 0) return true
    const wholesaler = p.wholesaler_id ? wholesalers[p.wholesaler_id] : null
    const productText = [
      p.name,
      p.sku,
      p.category,
      p.karat,
      p.stones,
      wholesaler?.company,
      wholesaler?.name,
      wholesaler?.city,
    ]
      .filter(Boolean)
      .map(s => String(s).toLowerCase())
      .join(' ')
    const match = searchWords.every(word => productText.includes(word))
    return match
  })

  function handleAddToCart(e, product) {
    e.preventDefault()
    e.stopPropagation()
    const price = getUnitPrice(product, ratePerGm)
    addItem(product, 1, price)
    toast.success('Added to cart')
  }

  if (loading) return (
    <div className="p-4 pb-6">
      <div className="h-11 bg-gray-200 animate-pulse rounded-xl mb-4" />
      <div className="h-12 bg-gray-200 animate-pulse rounded-xl mb-4" />
      <div className="flex gap-2 overflow-x-auto pb-2 mb-6">
        {[1, 2, 3, 4, 5].map(i => (
          <div key={i} className="h-9 w-20 bg-gray-200 animate-pulse rounded-xl flex-shrink-0" />
        ))}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {[1, 2, 3, 4, 5, 6].map(i => (
          <ProductCardSkeleton key={i} />
        ))}
      </div>
    </div>
  )

  return (
    <div className="p-4 pb-6">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex-1 relative">
          <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
          <input type="text" placeholder="Search products or wholesaler..." value={search} onChange={e => setSearch(e.target.value)} className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-gold-400 focus:border-gold-400" />
        </div>
      </div>

      <div className="mb-4 py-2 px-3 bg-navy-900 rounded-xl text-center">
        <p className="text-gold-400 text-sm font-semibold">Live Gold: ₹{(ratePerGm || 0).toLocaleString('en-IN')}/g</p>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0 scrollbar-hide">
        {CATEGORIES.map(cat => (
          <button key={cat} onClick={() => setCategory(cat)} className={`flex-shrink-0 px-4 py-2 rounded-xl text-sm font-medium transition-all ${category === cat ? 'bg-navy-900 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:border-gold-300'}`}>{cat}</button>
        ))}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mt-6">
        {filtered.map(p => {
          const price = getUnitPrice(p, ratePerGm)
          const wholesaler = p.wholesaler_id ? wholesalers[p.wholesaler_id] : null
          const companyName = wholesaler?.company || wholesaler?.name || null
          return (
            <Link key={p.id} to={`/product/${p.id}`} className="group bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm hover:shadow-md transition-all">
              <div className="aspect-square bg-cream-200 relative overflow-hidden">
                {p.image_url ? (
                  <img src={p.image_url} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-4xl text-gold-300 font-display">{p.category?.[0] || '?'}</div>
                )}
                <button type="button" onClick={e => handleAddToCart(e, p)} className="absolute bottom-2 right-2 w-10 h-10 bg-gold-500 text-navy-900 rounded-xl flex items-center justify-center shadow-lg hover:bg-gold-400 transition-colors opacity-0 group-hover:opacity-100 md:opacity-100">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
                </button>
              </div>
              <div className="p-3">
                <p className="font-semibold text-navy-900 text-sm truncate">{p.name || p.sku}</p>
                {companyName ? (
                  <p className="text-xs text-navy-700 font-semibold mt-1 truncate" title={companyName}>
                    <span className="text-gray-500 font-normal">Wholesaler: </span>{companyName}
                  </p>
                ) : (
                  <p className="text-xs text-gray-400 mt-1">Wholesaler: —</p>
                )}
                <p className="text-gold-600 font-bold mt-0.5">₹{(price || 0).toLocaleString('en-IN')}</p>
                <p className="text-xs text-gray-500 mt-0.5">Approx. {Number(p.net_weight_gm) || 0}g | {p.karat || '22K'}</p>
              </div>
            </Link>
          )
        })}
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-12 text-gray-500">
          <p>{searchLower ? 'No products match your search.' : 'No products found.'}</p>
          <p className="text-sm mt-1">{searchLower ? 'Try a different search or category.' : 'Wholesalers can publish products from their portal.'}</p>
        </div>
      )}
    </div>
  )
}
