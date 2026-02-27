import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../context/ToastContext'
import { ProductCardSkeleton } from '../components/Skeleton'

const CATEGORIES = ['Ring', 'Earrings', 'Necklace', 'Bracelet', 'Bangle', 'Pendant', 'Chain', 'Other']
const KARATS = ['14K', '18K', '22K', '24K']
const STATUSES = ['draft', 'published', 'archived']

export default function StoreProducts() {
  const { toast } = useToast()
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')
  const [filterCategory, setFilterCategory] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [goldRate, setGoldRate] = useState(null)
  
  const [form, setForm] = useState({
    name: '',
    category: 'Ring',
    karat: '22K',
    weight_grams: '',
    making_charge_percent: '',
    price: '',
    gst_percent: '',
    delivery_charge: '',
    description: '',
    status: 'draft',
    image_url: '',
    stock_quantity: '',
    sku: '',
  })

  const loadProducts = useCallback(async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    const { data, error } = await supabase
      .from('retail_products')
      .select('*')
      .eq('retailer_id', user.id)
      .order('created_at', { ascending: false })
    
    if (!error) setProducts(data || [])
    setLoading(false)
  }, [])

  const loadGoldRate = useCallback(async () => {
    const { data } = await supabase
      .from('gold_rate')
      .select('*')
      .order('effective_date', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (data) setGoldRate(data)
  }, [])

  useEffect(() => {
    const channel = supabase.channel('retailer-store-products-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'retail_products' }, () => loadProducts())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gold_rate' }, () => loadGoldRate())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [loadProducts, loadGoldRate])

  useEffect(() => {
    loadProducts()
    loadGoldRate()
  }, [loadProducts, loadGoldRate])

  function openNew() {
    setEditing(null)
    setForm({
      name: '',
      category: 'Ring',
      karat: '22K',
      weight_grams: '',
      making_charge_percent: '',
      price: '',
      gst_percent: '',
      delivery_charge: '',
      description: '',
      status: 'draft',
      image_url: '',
      stock_quantity: '',
      sku: '',
    })
    setShowModal(true)
  }

  function openEdit(p) {
    setEditing(p)
    setForm({
      name: p.name || '',
      category: p.category || 'Ring',
      karat: p.karat || '22K',
      weight_grams: p.weight_grams || '',
      making_charge_percent: p.making_charge_percent || '',
      price: p.price ?? '',
      gst_percent: p.gst_percent ?? '',
      delivery_charge: p.delivery_charge ?? '',
      description: p.description || '',
      status: p.status || 'draft',
      image_url: p.image_url || '',
      stock_quantity: p.stock_quantity ?? '',
      sku: p.sku || '',
    })
    setShowModal(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    if (!form.name.trim() || !form.weight_grams) {
      toast.error('Name and weight are required')
      return
    }
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    
    const payload = {
      name: form.name.trim(),
      category: form.category,
      karat: form.karat,
      weight_grams: parseFloat(form.weight_grams),
      making_charge_percent: parseFloat(form.making_charge_percent) || 0,
      price: form.price !== '' && Number(form.price) >= 0 ? Number(form.price) : null,
      gst_percent: form.gst_percent !== '' && Number(form.gst_percent) >= 0 ? Number(form.gst_percent) : null,
      delivery_charge: form.delivery_charge !== '' && Number(form.delivery_charge) >= 0 ? Number(form.delivery_charge) : null,
      description: form.description.trim(),
      status: form.status,
      image_url: form.image_url.trim() || null,
      stock_quantity: form.stock_quantity ? parseInt(form.stock_quantity) : null,
      sku: form.sku.trim() || null,
      retailer_id: user.id,
    }

    let error
    if (editing) {
      const res = await supabase
        .from('retail_products')
        .update(payload)
        .eq('id', editing.id)
      error = res.error
    } else {
      const res = await supabase
        .from('retail_products')
        .insert([payload])
      error = res.error
    }

    setSaving(false)
    if (error) {
      toast.error(error.message)
    } else {
      toast.success(editing ? 'Product updated' : 'Product created')
      setShowModal(false)
      loadProducts()
    }
  }

  async function handleDelete(id) {
    if (!confirm('Delete this product?')) return
    const { error } = await supabase.from('retail_products').delete().eq('id', id)
    if (error) toast.error(error.message)
    else {
      toast.success('Product deleted')
      loadProducts()
    }
  }

  async function toggleStatus(p) {
    const newStatus = p.status === 'published' ? 'draft' : 'published'
    const { error } = await supabase
      .from('retail_products')
      .update({ status: newStatus })
      .eq('id', p.id)
    if (error) toast.error(error.message)
    else {
      toast.success(newStatus === 'published' ? 'Product published' : 'Product unpublished')
      loadProducts()
    }
  }

  async function handleImageUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    
    const { data: { user } } = await supabase.auth.getUser()
    const ext = file.name.split('.').pop()
    const path = `${user.id}/${Date.now()}.${ext}`
    
    const { error } = await supabase.storage
      .from('retail-products')
      .upload(path, file)
    
    if (error) {
      toast.error('Upload failed: ' + error.message)
      return
    }
    
    const { data: { publicUrl } } = supabase.storage
      .from('retail-products')
      .getPublicUrl(path)
    
    setForm(f => ({ ...f, image_url: publicUrl }))
    toast.success('Image uploaded')
  }

  function calcPrice(p) {
    if (!goldRate) return null
    const rate = goldRate[`rate_${p.karat?.toLowerCase().replace('k', 'k')}`] || goldRate.rate_24k
    const goldValue = p.weight_grams * rate
    const making = goldValue * (p.making_charge_percent / 100)
    return goldValue + making
  }

  const filtered = products.filter(p => {
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false
    if (filterCategory && p.category !== filterCategory) return false
    if (filterStatus && p.status !== filterStatus) return false
    return true
  })

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-navy-900">My Products</h1>
        <button
          onClick={openNew}
          className="px-4 py-2 bg-gold-500 text-navy-900 font-semibold rounded-lg hover:bg-gold-400 transition-colors flex items-center gap-2"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Add Product
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
        <input
          type="text"
          placeholder="Search products..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
        />
        <select
          value={filterCategory}
          onChange={e => setFilterCategory(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
        >
          <option value="">All Categories</option>
          {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <select
          value={filterStatus}
          onChange={e => setFilterStatus(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
        >
          <option value="">All Statuses</option>
          {STATUSES.map(s => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map(i => <ProductCardSkeleton key={i} />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          {products.length === 0 ? 'No products yet. Add your first product!' : 'No products match filters.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(p => {
            const price = calcPrice(p)
            return (
              <div key={p.id} className="bg-white rounded-xl shadow-sm overflow-hidden">
                <div className="aspect-square bg-gray-100 relative">
                  {p.image_url ? (
                    <img src={p.image_url} alt={p.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-400">
                      <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                    </div>
                  )}
                  <span className={`absolute top-2 right-2 px-2 py-0.5 text-xs font-medium rounded-full ${
                    p.status === 'published' ? 'bg-green-100 text-green-700' :
                    p.status === 'archived' ? 'bg-gray-100 text-gray-600' :
                    'bg-amber-100 text-amber-700'
                  }`}>
                    {p.status}
                  </span>
                </div>
                <div className="p-4">
                  <h3 className="font-semibold text-navy-900 truncate">{p.name}</h3>
                  <div className="flex items-center gap-2 text-sm text-gray-600 mt-1">
                    <span>{p.category}</span>
                    <span>•</span>
                    <span>{p.karat}</span>
                    <span>•</span>
                    <span>{p.weight_grams}g</span>
                  </div>
                  {price && (
                    <p className="mt-2 text-lg font-bold text-gold-600">
                      ₹{price.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </p>
                  )}
                  {p.stock_quantity !== null && (
                    <p className={`text-xs mt-1 ${p.stock_quantity < 5 ? 'text-red-600' : 'text-gray-500'}`}>
                      Stock: {p.stock_quantity}
                    </p>
                  )}
                  <div className="flex items-center gap-2 mt-3">
                    <button
                      onClick={() => toggleStatus(p)}
                      className={`flex-1 px-3 py-1.5 text-sm font-medium rounded-lg transition-colors ${
                        p.status === 'published' 
                          ? 'bg-gray-100 text-gray-700 hover:bg-gray-200' 
                          : 'bg-green-100 text-green-700 hover:bg-green-200'
                      }`}
                    >
                      {p.status === 'published' ? 'Unpublish' : 'Publish'}
                    </button>
                    <button
                      onClick={() => openEdit(p)}
                      className="p-1.5 rounded-lg bg-blue-100 text-blue-700 hover:bg-blue-200 transition-colors"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => handleDelete(p.id)}
                      className="p-1.5 rounded-lg bg-red-100 text-red-700 hover:bg-red-200 transition-colors"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white px-4 py-3 border-b flex items-center justify-between">
              <h2 className="text-lg font-bold text-navy-900">
                {editing ? 'Edit Product' : 'Add Product'}
              </h2>
              <button onClick={() => setShowModal(false)} className="p-1 hover:bg-gray-100 rounded">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleSave} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Name *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                  >
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Karat</label>
                  <select
                    value={form.karat}
                    onChange={e => setForm(f => ({ ...f, karat: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                  >
                    {KARATS.map(k => <option key={k} value={k}>{k}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Weight (g) *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.weight_grams}
                    onChange={e => setForm(f => ({ ...f, weight_grams: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Making Charge %</label>
                  <input
                    type="number"
                    step="0.1"
                    value={form.making_charge_percent}
                    onChange={e => setForm(f => ({ ...f, making_charge_percent: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Selling price (₹)</label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={form.price}
                    onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                    placeholder="Final price to customer"
                  />
                  <p className="text-xs text-gray-500 mt-0.5">Leave empty to use gold + making %</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">GST %</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={form.gst_percent}
                    onChange={e => setForm(f => ({ ...f, gst_percent: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                    placeholder="e.g. 3"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Delivery charge (₹)</label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={form.delivery_charge}
                  onChange={e => setForm(f => ({ ...f, delivery_charge: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                  placeholder="Optional per-product delivery"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Stock Quantity</label>
                  <input
                    type="number"
                    value={form.stock_quantity}
                    onChange={e => setForm(f => ({ ...f, stock_quantity: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">SKU</label>
                  <input
                    type="text"
                    value={form.sku}
                    onChange={e => setForm(f => ({ ...f, sku: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                <select
                  value={form.status}
                  onChange={e => setForm(f => ({ ...f, status: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                >
                  {STATUSES.map(s => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Product Image</label>
                {form.image_url && (
                  <img src={form.image_url} alt="Preview" className="w-24 h-24 object-cover rounded-lg mb-2" />
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="w-full text-sm text-gray-600"
                />
                <p className="text-xs text-gray-500 mt-1">Or paste image URL:</p>
                <input
                  type="url"
                  value={form.image_url}
                  onChange={e => setForm(f => ({ ...f, image_url: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400 mt-1"
                  placeholder="https://..."
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 px-4 py-2 bg-gold-500 text-navy-900 font-semibold rounded-lg hover:bg-gold-400 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editing ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
