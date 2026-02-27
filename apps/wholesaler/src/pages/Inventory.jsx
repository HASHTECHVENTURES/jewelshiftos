import { useEffect, useRef, useState, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'

const CATEGORIES = ['Ring', 'Earrings', 'Necklace', 'Bracelet', 'Pendant', 'Bangle', 'Chain', 'Other']
const KARATS = ['18K', '22K', '24K']
const KARAT_MULTIPLIER = { '24K': 1.0, '22K': 0.916, '18K': 0.75 }
const STATUS_OPTIONS = ['all', 'draft', 'published', 'archived', 'low_stock']
const STATUS_LABELS = { all: 'All', draft: 'Draft', published: 'Live', archived: 'Archived', low_stock: 'Low Stock' }
const STATUS_BADGE = {
  draft: 'bg-gray-100 text-gray-600 border-gray-200',
  published: 'bg-green-50 text-green-700 border-green-200',
  archived: 'bg-red-50 text-red-600 border-red-200',
}
const PAGE_SIZE = 15
const BUCKET = 'product-images'

export default function Inventory() {
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  const [activeTab, setActiveTab] = useState(tabParam === 'quick' ? 'quick' : tabParam === 'upload' ? 'upload' : 'catalog')
  const [products, setProducts] = useState([])
  const [productImages, setProductImages] = useState({})
  const [loading, setLoading] = useState(true)
  const [userId, setUserId] = useState(null)

  // Catalog state
  const [search, setSearch] = useState('')
  const [filterCategory, setFilterCategory] = useState('all')
  const [filterKarat, setFilterKarat] = useState('all')
  const [filterStatus, setFilterStatus] = useState('all')
  const [sortField, setSortField] = useState('created_at')
  const [sortAsc, setSortAsc] = useState(false)
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState(new Set())

  // Edit modal
  const [editProduct, setEditProduct] = useState(null)
  const [editForm, setEditForm] = useState(null)
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState('')

  // Stock adjust modal
  const [stockProduct, setStockProduct] = useState(null)
  const [stockQty, setStockQty] = useState('')
  const [stockType, setStockType] = useState('in')
  const [stockReason, setStockReason] = useState('')
  const [stockSaving, setStockSaving] = useState(false)

  // Quick Add
  const [form, setForm] = useState({
    sku: '', name: '', category: 'Ring', karat: '22K',
    gross_weight_gm: '', net_weight_gm: '', stones: '', making_charge: '', selling_price: '', image_url: '',
    stock_quantity: '', low_stock_threshold: '',
  })
  const [saving, setSaving] = useState(false)
  const [quickAddError, setQuickAddError] = useState('')

  // Pricing rules (from Pricing page) – used to auto-fill making charge and show est. price
  const [pricingRules, setPricingRules] = useState([])
  const [goldRate, setGoldRate] = useState(null)

  // Bulk Upload
  const [previewData, setPreviewData] = useState([])
  const [bulkSaving, setBulkSaving] = useState(false)
  const [bulkError, setBulkError] = useState('')
  const [bulkSuccess, setBulkSuccess] = useState('')
  const fileInputRef = useRef(null)
  const editImageRef = useRef(null)
  const quickImageRef = useRef(null)

  // Confirm delete
  const [deleteConfirm, setDeleteConfirm] = useState(null)

  // Toast
  const [toast, setToast] = useState(null)
  function showToast(msg) { setToast(msg); setTimeout(() => setToast(null), 3000) }

  const loadProducts = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    setUserId(user?.id)
    const { data } = await supabase
      .from('products')
      .select('*')
      .eq('wholesaler_id', user.id)
      .order('created_at', { ascending: false })
    setProducts(data ?? [])

    const ids = (data ?? []).map(p => p.id)
    if (ids.length > 0) {
      const { data: imgs } = await supabase
        .from('product_images')
        .select('*')
        .in('product_id', ids)
        .order('sort_order', { ascending: true })
      const map = {}
      for (const img of (imgs ?? [])) {
        if (!map[img.product_id]) map[img.product_id] = []
        map[img.product_id].push(img)
      }
      setProductImages(map)
    }
    setLoading(false)
  }, [])

  useEffect(() => { loadProducts() }, [loadProducts])

  useEffect(() => {
    const channel = supabase.channel('wholesaler-inventory-live').on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => loadProducts()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [loadProducts])

  const loadPricingRules = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user?.id) return
    const [rateRes, rulesRes] = await Promise.all([
      supabase.from('gold_rate').select('rate_per_gm').order('updated_at', { ascending: false }).limit(1).maybeSingle(),
      supabase.from('wholesaler_pricing_rules').select('*').eq('wholesaler_id', user.id).order('category'),
    ])
    setGoldRate(rateRes.data?.rate_per_gm ?? null)
    setPricingRules(rulesRes.data ?? [])
  }, [])

  useEffect(() => {
    if (userId) loadPricingRules()
  }, [userId, loadPricingRules])

  // When pricing rules load and we're on Quick Add, auto-fill making charge for current category if empty
  useEffect(() => {
    if (activeTab !== 'quick' || pricingRules.length === 0) return
    setForm(prev => {
      const rule = pricingRules.find(r => r.category === prev.category)
      if (!rule || prev.making_charge !== '') return prev
      return { ...prev, making_charge: rule.making_charge != null ? String(rule.making_charge) : '' }
    })
  }, [activeTab, pricingRules])

  function handleCategoryChange(category) {
    const rule = pricingRules.find(r => r.category === category)
    setForm(prev => ({
      ...prev,
      category,
      making_charge: rule != null && rule.making_charge != null ? String(rule.making_charge) : prev.making_charge,
    }))
  }

  function handleTabChange(tab) {
    setActiveTab(tab)
    setSearchParams(tab === 'catalog' ? {} : { tab })
  }

  // ── Filtering & sorting ──
  const filtered = products.filter(p => {
    if (filterStatus === 'low_stock') {
      if (p.status === 'archived') return false
      const sq = p.stock_quantity ?? null
      const lt = p.low_stock_threshold ?? 5
      if (sq === null || sq > lt) return false
    } else if (filterStatus !== 'all' && p.status !== filterStatus) return false
    if (filterCategory !== 'all' && p.category !== filterCategory) return false
    if (filterKarat !== 'all' && p.karat !== filterKarat) return false
    if (search) {
      const q = search.toLowerCase()
      if (!(p.sku?.toLowerCase().includes(q) || p.name?.toLowerCase().includes(q) || p.stones?.toLowerCase().includes(q))) return false
    }
    return true
  })

  const sorted = [...filtered].sort((a, b) => {
    let va = a[sortField], vb = b[sortField]
    if (typeof va === 'string') va = va.toLowerCase()
    if (typeof vb === 'string') vb = vb.toLowerCase()
    if (va == null) va = ''
    if (vb == null) vb = ''
    if (va < vb) return sortAsc ? -1 : 1
    if (va > vb) return sortAsc ? 1 : -1
    return 0
  })

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE))
  const paginated = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const lowStockCount = products.filter(p => p.status !== 'archived' && p.stock_quantity != null && p.stock_quantity <= (p.low_stock_threshold ?? 5)).length

  function handleSort(field) {
    if (sortField === field) setSortAsc(!sortAsc)
    else { setSortField(field); setSortAsc(true) }
  }

  // ── Select / bulk ──
  function toggleSelect(id) {
    setSelected(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s })
  }
  function toggleSelectAll() {
    if (selected.size === paginated.length) setSelected(new Set())
    else setSelected(new Set(paginated.map(p => p.id)))
  }

  async function bulkAction(action) {
    const ids = [...selected]
    if (ids.length === 0) return
    if (action === 'publish') {
      await supabase.from('products').update({ status: 'published' }).in('id', ids)
      showToast(`${ids.length} product(s) published`)
    } else if (action === 'archive') {
      await supabase.from('products').update({ status: 'archived' }).in('id', ids)
      showToast(`${ids.length} product(s) archived`)
    } else if (action === 'delete') {
      const hasOrders = products.filter(p => ids.includes(p.id))
      await supabase.from('product_images').delete().in('product_id', ids)
      await supabase.from('products').delete().in('id', ids)
      showToast(`${ids.length} product(s) deleted`)
    }
    setSelected(new Set())
    loadProducts()
  }

  // ── Edit ──
  function openEdit(product) {
    setEditProduct(product)
    setEditForm({
      sku: product.sku || '', name: product.name || '', category: product.category || 'Ring',
      karat: product.karat || '22K', gross_weight_gm: product.gross_weight_gm ?? '',
      net_weight_gm: product.net_weight_gm ?? '', stones: product.stones || '',
      making_charge: product.making_charge ?? '', selling_price: product.selling_price ?? '', image_url: product.image_url || '',
      stock_quantity: product.stock_quantity ?? '', low_stock_threshold: product.low_stock_threshold ?? '',
      status: product.status || 'draft',
    })
    setEditError('')
  }

  async function saveEdit() {
    if (!editProduct || !editForm) return
    setEditSaving(true)
    setEditError('')
    const gross = Number(editForm.gross_weight_gm)
    const net = Number(editForm.net_weight_gm)
    if (!Number.isFinite(gross) || gross <= 0 || !Number.isFinite(net) || net <= 0) {
      setEditError('Gross and net weight must be positive numbers.')
      setEditSaving(false)
      return
    }
    const sellingPriceVal = editForm.selling_price === '' ? null : Number(editForm.selling_price)
    const { error } = await supabase.from('products').update({
      sku: editForm.sku.trim(),
      name: editForm.name.trim(),
      category: editForm.category,
      karat: editForm.karat,
      gross_weight_gm: gross,
      net_weight_gm: net,
      weight_gm: net,
      stones: editForm.stones.trim() || null,
      making_charge: Number(editForm.making_charge) || 0,
      selling_price: sellingPriceVal != null && sellingPriceVal > 0 ? sellingPriceVal : null,
      image_url: editForm.image_url.trim() || null,
      stock_quantity: editForm.stock_quantity === '' ? null : Number(editForm.stock_quantity),
      low_stock_threshold: editForm.low_stock_threshold === '' ? null : Number(editForm.low_stock_threshold),
      status: editForm.status,
    }).eq('id', editProduct.id)
    setEditSaving(false)
    if (error) { setEditError(error.message); return }
    showToast('Product updated')
    setEditProduct(null)
    loadProducts()
  }

  // ── Delete ──
  async function confirmDelete(product) {
    await supabase.from('product_images').delete().eq('product_id', product.id)
    await supabase.from('products').delete().eq('id', product.id)
    showToast(`"${product.name}" deleted`)
    setDeleteConfirm(null)
    loadProducts()
  }

  // ── Archive ──
  async function archiveProduct(product) {
    await supabase.from('products').update({ status: 'archived' }).eq('id', product.id)
    showToast(`"${product.name}" archived`)
    loadProducts()
  }

  // ── Stock adjust ──
  async function saveStockAdjust() {
    if (!stockProduct) return
    const qty = parseInt(stockQty, 10)
    if (!Number.isFinite(qty) || qty <= 0) return
    setStockSaving(true)
    const signed = stockType === 'out' ? -qty : qty
    const newQty = Math.max(0, (stockProduct.stock_quantity || 0) + signed)
    await supabase.from('products').update({ stock_quantity: newQty }).eq('id', stockProduct.id)
    await supabase.from('stock_movements').insert({
      product_id: stockProduct.id,
      quantity: qty,
      type: stockType,
      reason: stockReason.trim() || null,
      created_by: userId,
    })
    setStockSaving(false)
    showToast(`Stock ${stockType === 'in' ? 'added' : stockType === 'out' ? 'removed' : 'adjusted'}: ${qty} units`)
    setStockProduct(null)
    setStockQty('')
    setStockReason('')
    loadProducts()
  }

  // ── Image upload helper ──
  async function uploadImage(file) {
    if (!userId) return null
    const ext = (file.name || '').split('.').pop()?.toLowerCase() || 'jpg'
    const safeExt = ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext) ? ext : 'jpg'
    const path = `${userId}/${crypto.randomUUID()}.${safeExt}`
    const { data, error } = await supabase.storage.from(BUCKET).upload(path, file, { upsert: false })
    if (error) throw error
    const { data: { publicUrl } } = supabase.storage.from(BUCKET).getPublicUrl(data.path)
    return publicUrl
  }

  // ── Add additional image to product ──
  async function addProductImage(productId, file) {
    const url = await uploadImage(file)
    if (!url) return
    const existing = productImages[productId] || []
    await supabase.from('product_images').insert({ product_id: productId, image_url: url, sort_order: existing.length })
    loadProducts()
    showToast('Image added')
  }

  async function removeProductImage(imgId) {
    await supabase.from('product_images').delete().eq('id', imgId)
    loadProducts()
  }

  // ── Quick Add ──
  async function handleQuickAdd(e) {
    e.preventDefault()
    setQuickAddError('')
    setSaving(true)
    const gross = Number(form.gross_weight_gm)
    const net = Number(form.net_weight_gm)
    if (!Number.isFinite(gross) || gross <= 0 || !Number.isFinite(net) || net <= 0) {
      setQuickAddError('Please enter valid gross and net weight.')
      setSaving(false)
      return
    }
    const sellingPriceVal = form.selling_price === '' ? null : Number(form.selling_price)
    const { error } = await supabase.from('products').insert({
      wholesaler_id: userId,
      sku: form.sku.trim(),
      name: form.name.trim(),
      category: form.category,
      karat: form.karat,
      gross_weight_gm: gross,
      net_weight_gm: net,
      weight_gm: net,
      stones: form.stones.trim() || null,
      making_charge: Number(form.making_charge) || 0,
      selling_price: sellingPriceVal != null && sellingPriceVal > 0 ? sellingPriceVal : null,
      image_url: form.image_url.trim() || null,
      stock_quantity: form.stock_quantity === '' ? null : Number(form.stock_quantity),
      low_stock_threshold: form.low_stock_threshold === '' ? null : Number(form.low_stock_threshold),
      status: 'draft',
    })
    setSaving(false)
    if (error) { setQuickAddError(error.message); return }
    setForm({ sku: '', name: '', category: 'Ring', karat: '22K', gross_weight_gm: '', net_weight_gm: '', stones: '', making_charge: '', selling_price: '', image_url: '', stock_quantity: '', low_stock_threshold: '' })
    showToast('Product added as draft')
    loadProducts()
  }

  // ── Bulk CSV Upload ──
  const categoryMap = { rings: 'Ring', ring: 'Ring', necklaces: 'Necklace', necklace: 'Necklace', bangles: 'Bangle', bangle: 'Bangle', earrings: 'Earrings', pendant: 'Pendant', pendants: 'Pendant', chain: 'Chain', chains: 'Chain', other: 'Other' }

  function parseCSVLine(line) {
    const out = []; let cur = '', inQ = false
    for (let i = 0; i < line.length; i++) {
      const c = line[i]
      if (c === '"') { inQ = !inQ; continue }
      if (!inQ && c === ',') { out.push(cur.trim()); cur = ''; continue }
      cur += c
    }
    out.push(cur.trim())
    return out
  }

  function pick(row, ...keys) {
    for (const k of keys) {
      const v = row[k] || row[k?.toLowerCase?.()]
      if (v !== undefined && v !== '') return String(v).trim()
    }
    return ''
  }

  function handleFileUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setBulkError(''); setBulkSuccess('')
    const reader = new FileReader()
    reader.onload = (event) => {
      let text = event.target?.result
      if (typeof text !== 'string') return
      text = text.replace(/^\uFEFF/, '')
      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
      if (lines.length < 2) { setBulkError('CSV must have a header row and at least one data row.'); return }
      const rawHeaders = parseCSVLine(lines[0]).map(h => h.replace(/^"|"$/g, '').trim())
      const lower = s => (s || '').toLowerCase().replace(/\s+/g, ' ').trim()
      const allRows = []
      for (let idx = 1; idx < lines.length; idx++) {
        const values = parseCSVLine(lines[idx]).map(v => v.replace(/^"|"$/g, '').trim())
        const obj = {}
        rawHeaders.forEach((h, i) => { obj[h] = values[i] ?? '' })
        const get = (sub) => { const h = rawHeaders.find(x => lower(x).includes(sub)); return h ? (obj[h] ?? '') : '' }
        obj.sku = (obj.sku ?? obj.SKU ?? get('sku')).toString().trim()
        obj.name = (obj.name ?? obj.Name ?? get('name')).toString().trim() || obj.sku
        obj.category = (obj.category ?? obj.Category ?? get('category')).toString().trim()
        obj.karat = (obj.karat ?? obj.Karat ?? get('karat')).toString().trim()
        obj.gross_weight_gm = (obj.gross_weight_gm ?? obj['Gross Wt (g)'] ?? obj.gross_wt ?? get('gross')).toString().trim()
        obj.net_weight_gm = (obj.net_weight_gm ?? obj['Net Wt (g)'] ?? obj.net_wt ?? get('net')).toString().trim()
        obj.making_charge = (obj.making_charge ?? obj.making ?? obj['Making ($)'] ?? get('making')).toString().trim()
        obj.image_url = (obj.image_url ?? obj.images ?? obj['Images (URL)'] ?? get('image')).toString().trim() || null
        obj.stones = (obj.stones ?? obj.Stones ?? get('stones')).toString().trim() || null
        obj.stock_quantity = (obj.stock_quantity ?? obj.stock ?? obj['Stock Qty'] ?? get('stock')).toString().trim() || null
        allRows.push(obj)
      }
      const validated = allRows.map(r => {
        const sku = pick(r, 'sku', 'SKU')
        const name = pick(r, 'name', 'Name') || sku
        let cat = pick(r, 'category', 'Category')
        cat = categoryMap[cat?.toLowerCase()] || (CATEGORIES.includes(cat) ? cat : 'Other')
        let karat = pick(r, 'karat', 'Karat')
        if (!KARATS.includes(karat)) karat = '22K'
        const gross = parseFloat(pick(r, 'gross_weight_gm', 'gross_wt') || '0')
        const net = parseFloat(pick(r, 'net_weight_gm', 'net_wt') || '0')
        const making = parseFloat(pick(r, 'making_charge', 'making') || '0') || 0
        const imageUrl = pick(r, 'image_url', 'images') || null
        const stones = pick(r, 'stones') || null
        const stockQty = pick(r, 'stock_quantity', 'stock') || null
        let error = null
        if (!sku) error = 'Missing SKU'
        else if (!(gross > 0 && net > 0)) error = 'Invalid weight'
        return { sku, name, category: cat, karat, gross_weight_gm: gross, net_weight_gm: net, making_charge: making, image_url: imageUrl, stones, stock_quantity: stockQty, error, _valid: !error }
      })
      setPreviewData(validated)
    }
    reader.readAsText(file)
  }

  async function bulkSave(asDraft) {
    const valid = previewData.filter(r => r._valid)
    if (valid.length === 0) { setBulkError('No valid rows.'); return }
    setBulkError(''); setBulkSaving(true)
    const status = asDraft ? 'draft' : 'published'
    const rows = valid.map(row => ({
      wholesaler_id: userId, sku: row.sku, name: row.name, category: row.category, karat: row.karat,
      gross_weight_gm: Number(row.gross_weight_gm) || 0, net_weight_gm: Number(row.net_weight_gm) || 0,
      weight_gm: Number(row.net_weight_gm) || 0, stones: row.stones || null,
      making_charge: Number(row.making_charge) || 0, image_url: row.image_url || null,
      stock_quantity: row.stock_quantity ? parseInt(row.stock_quantity, 10) : null, status,
    }))
    const { data, error } = await supabase.from('products').insert(rows).select('id')
    setBulkSaving(false)
    if (error) { setBulkError(error.message); return }
    setBulkSuccess(`${data?.length ?? rows.length} product(s) ${asDraft ? 'saved as draft' : 'published'}.`)
    setPreviewData([])
    if (fileInputRef.current) fileInputRef.current.value = ''
    loadProducts()
    setTimeout(() => setBulkSuccess(''), 5000)
  }

  // ── Export CSV ──
  function exportCSV() {
    const data = filterStatus === 'all' && filterCategory === 'all' && filterKarat === 'all' && !search ? products : filtered
    if (data.length === 0) return
    const headers = ['SKU', 'Name', 'Category', 'Karat', 'Gross Wt (g)', 'Net Wt (g)', 'Stones', 'Making Charge', 'Stock Qty', 'Low Stock Threshold', 'Status', 'Image URL']
    const rows = data.map(p => [
      p.sku, p.name, p.category, p.karat, p.gross_weight_gm, p.net_weight_gm,
      p.stones || '', p.making_charge, p.stock_quantity ?? '', p.low_stock_threshold ?? '',
      p.status, p.image_url || '',
    ])
    const csv = [headers, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `jewelshift-catalog-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    showToast(`Exported ${data.length} products`)
  }

  const bulkValidCount = previewData.filter(r => r._valid).length
  const bulkErrorCount = previewData.length - bulkValidCount

  if (loading) return <div className="p-8 flex items-center justify-center h-64"><div className="w-10 h-10 border-4 border-gold-500 border-t-transparent rounded-full animate-spin" /></div>

  return (
    <div className="space-y-0">
      {/* Toast */}
      {toast && <div className="fixed top-4 right-4 z-50 bg-navy-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium animate-fade-in">{toast}</div>}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <h1 className="text-2xl font-display font-bold text-navy-900">Inventory</h1>
        <div className="flex items-center gap-2">
          {lowStockCount > 0 && (
            <button type="button" onClick={() => { setFilterStatus('low_stock'); setActiveTab('catalog'); setPage(1) }} className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs font-semibold hover:bg-red-100">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" /></svg>
              {lowStockCount} Low Stock
            </button>
          )}
          <button type="button" onClick={exportCSV} className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-medium text-navy-800 hover:bg-gray-50">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
            Export CSV
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-6 border-b border-gray-200 mb-5">
        {[{ key: 'catalog', label: 'Catalog' }, { key: 'upload', label: 'Bulk Upload' }, { key: 'quick', label: 'Quick Add' }].map(t => (
          <button key={t.key} onClick={() => handleTabChange(t.key)} className={`pb-3 text-sm font-medium border-b-2 transition-colors ${activeTab === t.key ? 'border-gold-500 text-gold-600' : 'border-transparent text-gray-500 hover:text-navy-900'}`}>
            {t.label}
            {t.key === 'catalog' && <span className="ml-1.5 text-xs text-gray-400">({products.filter(p => p.status !== 'archived').length})</span>}
          </button>
        ))}
      </div>

      {/* ━━━━ CATALOG TAB ━━━━ */}
      {activeTab === 'catalog' && (
        <div className="space-y-4">
          {/* Search + Filters */}
          <div className="flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
              <input type="text" placeholder="Search SKU, name, or stones..." value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-gold-400" />
            </div>
            <select value={filterCategory} onChange={e => { setFilterCategory(e.target.value); setPage(1) }} className="px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white">
              <option value="all">All Categories</option>
              {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={filterKarat} onChange={e => { setFilterKarat(e.target.value); setPage(1) }} className="px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white">
              <option value="all">All Karats</option>
              {KARATS.map(k => <option key={k} value={k}>{k}</option>)}
            </select>
            <div className="flex gap-1">
              {STATUS_OPTIONS.map(s => (
                <button key={s} onClick={() => { setFilterStatus(s); setPage(1) }} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${filterStatus === s ? 'bg-navy-900 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                  {STATUS_LABELS[s]}
                  {s === 'low_stock' && lowStockCount > 0 && <span className="ml-1 text-red-400">({lowStockCount})</span>}
                </button>
              ))}
            </div>
          </div>

          {/* Bulk action bar */}
          {selected.size > 0 && (
            <div className="flex items-center gap-3 bg-gold-50 border border-gold-200 rounded-xl px-4 py-2.5">
              <span className="text-sm font-medium text-navy-900">{selected.size} selected</span>
              <button type="button" onClick={() => bulkAction('publish')} className="px-3 py-1 text-xs bg-green-600 text-white rounded-lg font-medium hover:bg-green-700">Publish</button>
              <button type="button" onClick={() => bulkAction('archive')} className="px-3 py-1 text-xs bg-gray-600 text-white rounded-lg font-medium hover:bg-gray-700">Archive</button>
              <button type="button" onClick={() => bulkAction('delete')} className="px-3 py-1 text-xs bg-red-600 text-white rounded-lg font-medium hover:bg-red-700">Delete</button>
              <button type="button" onClick={() => setSelected(new Set())} className="ml-auto text-xs text-gray-500 hover:text-navy-900">Clear</button>
            </div>
          )}

          {/* Product table */}
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100">
                    <th className="pl-4 pr-2 py-3 w-10">
                      <input type="checkbox" checked={paginated.length > 0 && selected.size === paginated.length} onChange={toggleSelectAll} className="rounded border-gray-300 text-gold-500 focus:ring-gold-400" />
                    </th>
                    <th className="px-3 py-3 w-14" />
                    {[
                      { key: 'sku', label: 'SKU' }, { key: 'name', label: 'Name' }, { key: 'category', label: 'Category' },
                      { key: 'karat', label: 'Karat' }, { key: 'net_weight_gm', label: 'Net Wt' },
                      { key: 'selling_price', label: 'Price' },
                      { key: 'stock_quantity', label: 'Stock' }, { key: 'status', label: 'Status' },
                    ].map(col => (
                      <th key={col.key} className="text-left px-3 py-3 font-semibold text-navy-800 text-xs cursor-pointer hover:text-gold-600 select-none" onClick={() => handleSort(col.key)}>
                        <span className="flex items-center gap-1">
                          {col.label}
                          {sortField === col.key && <span className="text-gold-500">{sortAsc ? '↑' : '↓'}</span>}
                        </span>
                      </th>
                    ))}
                    <th className="px-3 py-3 text-right font-semibold text-navy-800 text-xs">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginated.length === 0 ? (
                    <tr><td colSpan={10} className="px-4 py-12 text-center text-gray-400">No products match your filters.</td></tr>
                  ) : paginated.map(p => {
                    const isLow = p.stock_quantity != null && p.stock_quantity <= (p.low_stock_threshold ?? 5)
                    const imgs = productImages[p.id] || []
                    return (
                      <tr key={p.id} className={`border-t border-gray-50 hover:bg-gray-50/50 transition-colors ${selected.has(p.id) ? 'bg-gold-50/30' : ''}`}>
                        <td className="pl-4 pr-2 py-3">
                          <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggleSelect(p.id)} className="rounded border-gray-300 text-gold-500 focus:ring-gold-400" />
                        </td>
                        <td className="px-3 py-3">
                          <div className="w-10 h-10 rounded-lg bg-gray-100 overflow-hidden flex-shrink-0">
                            {p.image_url ? <img src={p.image_url} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-gray-400 text-xs font-bold">{p.category?.[0]}</div>}
                          </div>
                        </td>
                        <td className="px-3 py-3 font-mono text-xs text-navy-800">{p.sku}</td>
                        <td className="px-3 py-3 text-navy-900 text-xs font-medium max-w-[180px] truncate">
                          {p.name}
                          {imgs.length > 0 && <span className="ml-1 text-gray-400 text-[10px]">+{imgs.length} img</span>}
                        </td>
                        <td className="px-3 py-3 text-gray-600 text-xs">{p.category}</td>
                        <td className="px-3 py-3 text-gray-600 text-xs">{p.karat}</td>
                        <td className="px-3 py-3 text-gray-600 text-xs">{p.net_weight_gm}g</td>
                        <td className="px-3 py-3 text-xs">
                          {p.selling_price ? (
                            <span className="font-semibold text-gold-600">₹{Number(p.selling_price).toLocaleString('en-IN')}</span>
                          ) : (
                            <span className="text-gray-400 italic">Not set</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-xs">
                          {p.stock_quantity == null ? (
                            <span className="text-gray-400">—</span>
                          ) : (
                            <span className={`font-semibold ${isLow ? 'text-red-600' : 'text-navy-900'}`}>
                              {p.stock_quantity}
                              {isLow && <span className="ml-1 text-[10px] text-red-500">LOW</span>}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold border ${STATUS_BADGE[p.status] || 'bg-gray-100 text-gray-600 border-gray-200'}`}>
                            {p.status === 'published' ? 'Live' : p.status === 'draft' ? 'Draft' : 'Archived'}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button type="button" onClick={() => openEdit(p)} title="Edit" className="p-1.5 rounded-lg text-gray-500 hover:text-navy-900 hover:bg-gray-100">
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                            </button>
                            <button type="button" onClick={() => setStockProduct(p)} title="Adjust Stock" className="p-1.5 rounded-lg text-gray-500 hover:text-navy-900 hover:bg-gray-100">
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" /></svg>
                            </button>
                            {p.status !== 'archived' ? (
                              <button type="button" onClick={() => archiveProduct(p)} title="Archive" className="p-1.5 rounded-lg text-gray-500 hover:text-orange-600 hover:bg-orange-50">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" /></svg>
                              </button>
                            ) : null}
                            <button type="button" onClick={() => setDeleteConfirm(p)} title="Delete" className="p-1.5 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50">
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {/* Pagination */}
            {totalPages > 1 && (
              <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between">
                <span className="text-xs text-gray-500">{filtered.length} product{filtered.length !== 1 ? 's' : ''}</span>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                  </button>
                  <span className="px-3 py-1 text-sm font-medium text-navy-900">{page} / {totalPages}</span>
                  <button type="button" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages} className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ━━━━ BULK UPLOAD TAB ━━━━ */}
      {activeTab === 'upload' && (
        <div className="space-y-5 max-w-4xl">
          <div className="bg-white rounded-2xl border border-gray-100 p-6">
            <label className="block border-2 border-dashed border-gold-300 rounded-xl p-8 text-center hover:border-gold-400 transition-colors cursor-pointer bg-cream-100/50">
              <input ref={fileInputRef} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={handleFileUpload} />
              <div className="w-14 h-14 mx-auto mb-3 text-gold-400">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg>
              </div>
              <p className="text-gray-700 font-medium text-sm mb-1">Drag & drop your CSV file here, or click to browse</p>
              <p className="text-gray-400 text-xs mt-2">
                <strong>Required:</strong> SKU, Category, Karat, Gross Wt (g), Net Wt (g) &nbsp;·&nbsp;
                <strong>Optional:</strong> Name, Stones, Making Charge, Image URL, Stock Qty
              </p>
            </label>
          </div>

          {/* Preview */}
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            <div className="p-4 border-b border-gray-100 flex flex-wrap items-center gap-3">
              <p className="text-sm text-gray-600 flex-1">
                {previewData.length ? (
                  bulkValidCount === 0 ? 'No valid rows. Check SKU and weights.' :
                  bulkErrorCount > 0 ? `${previewData.length} rows: ${bulkValidCount} valid, ${bulkErrorCount} errors.` :
                  `All ${previewData.length} rows valid.`
                ) : 'Upload a CSV to preview rows here.'}
              </p>
              {bulkError && <p className="text-sm text-red-600">{bulkError}</p>}
              {bulkSuccess && <p className="text-sm text-emerald-600">{bulkSuccess}</p>}
            </div>
            {previewData.length > 0 && (
              <>
                <div className="overflow-x-auto max-h-72">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-navy-900 text-white">
                        {['SKU', 'Name', 'Category', 'Karat', 'Gross Wt', 'Net Wt', 'Stones', 'Making', 'Stock', 'Status'].map(h => (
                          <th key={h} className="text-left px-4 py-2.5 font-medium text-xs">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {previewData.map((row, i) => (
                        <tr key={i} className={`border-t ${row.error ? 'bg-red-50' : 'bg-white'}`}>
                          <td className="px-4 py-2.5 text-xs font-mono">{row.sku || '—'}</td>
                          <td className="px-4 py-2.5 text-xs">{row.name || '—'}</td>
                          <td className="px-4 py-2.5 text-xs">{row.category}</td>
                          <td className="px-4 py-2.5 text-xs">{row.karat}</td>
                          <td className="px-4 py-2.5 text-xs">{row.gross_weight_gm}</td>
                          <td className="px-4 py-2.5 text-xs">{row.net_weight_gm}</td>
                          <td className="px-4 py-2.5 text-xs">{row.stones || '—'}</td>
                          <td className="px-4 py-2.5 text-xs">{row.making_charge}</td>
                          <td className="px-4 py-2.5 text-xs">{row.stock_quantity || '—'}</td>
                          <td className="px-4 py-2.5 text-xs">{row.error ? <span className="text-red-500">{row.error}</span> : <span className="text-green-600">Ready</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="bg-navy-900 px-4 py-3 flex justify-end gap-3">
                  <button type="button" onClick={() => bulkSave(true)} disabled={bulkSaving || bulkValidCount === 0} className="px-5 py-2 bg-navy-700 text-white rounded-lg text-sm border border-navy-600 disabled:opacity-50 hover:bg-navy-600">Save as Draft</button>
                  <button type="button" onClick={() => bulkSave(false)} disabled={bulkSaving || bulkValidCount === 0} className="px-5 py-2 bg-gold-400 text-navy-900 font-medium rounded-lg text-sm disabled:opacity-50 hover:bg-gold-500">{bulkSaving ? 'Saving...' : 'Publish to Live Catalog'}</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ━━━━ QUICK ADD TAB ━━━━ */}
      {activeTab === 'quick' && (
        <div className="max-w-3xl">
          <div className="bg-white rounded-2xl border border-gray-100 p-6">
            <h3 className="font-semibold text-navy-900 mb-5">Add New Product</h3>
            <form onSubmit={handleQuickAdd} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field label="SKU *" value={form.sku} onChange={v => setForm({ ...form, sku: v })} placeholder="JS-R-001" required />
                <Field label="Name *" value={form.name} onChange={v => setForm({ ...form, name: v })} placeholder="Diamond Ring Classic" required />
                <div>
                  <label className="block text-sm font-medium text-navy-700 mb-1.5">Category *</label>
                  <select value={form.category} onChange={e => handleCategoryChange(e.target.value)} className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-gold-400">
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <p className="text-xs text-gray-500 mt-0.5">Making charge auto-fills from your Pricing rules.</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-navy-700 mb-1.5">Karat *</label>
                  <select value={form.karat} onChange={e => setForm({ ...form, karat: e.target.value })} className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-gold-400">
                    {KARATS.map(k => <option key={k} value={k}>{k}</option>)}
                  </select>
                </div>
                <Field label="Gross Weight (g) *" value={form.gross_weight_gm} onChange={v => setForm({ ...form, gross_weight_gm: v })} type="number" step="0.01" placeholder="5.20" required />
                <Field label="Net Weight (g) *" value={form.net_weight_gm} onChange={v => setForm({ ...form, net_weight_gm: v })} type="number" step="0.01" placeholder="4.80" required />
                <Field label="Making Charge (₹)" value={form.making_charge} onChange={v => setForm({ ...form, making_charge: v })} type="number" step="0.01" placeholder="250" />
              </div>

              <div className="bg-gold-50 border border-gold-200 rounded-xl p-4">
                <h4 className="text-sm font-semibold text-navy-900 mb-3">Product Pricing</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-navy-700 mb-1.5">Your Selling Price (₹) *</label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      value={form.selling_price}
                      onChange={e => setForm({ ...form, selling_price: e.target.value })}
                      placeholder="Enter the price you want to charge"
                      className="w-full px-3 py-2.5 border border-gold-300 rounded-xl text-sm focus:ring-2 focus:ring-gold-400 bg-white text-lg font-semibold"
                    />
                    <p className="text-xs text-gray-500 mt-1">This is the price retailers will see in their catalog.</p>
                  </div>
                {(() => {
                  const weight = parseFloat(form.gross_weight_gm || form.net_weight_gm) || 0
                  const rule = pricingRules.find(r => r.category === form.category)
                  const baseRate = goldRate ?? 0
                  const mult = KARAT_MULTIPLIER[form.karat] ?? 0.916
                  const making = Number(form.making_charge) || 0
                  const margin = (Number(rule?.margin_pct) ?? 0) / 100
                  const goldValue = baseRate * mult * weight
                  const estTotal = weight > 0 && (baseRate > 0 || making > 0) ? Math.round(goldValue * (1 + margin) + making) : null
                  return estTotal != null ? (
                    <div className="rounded-xl bg-white border border-gold-100 px-3 py-2.5">
                      <p className="text-sm font-medium text-navy-800">Suggested price ({form.karat})</p>
                      <p className="text-lg font-bold text-gold-600">₹{estTotal.toLocaleString('en-IN')}</p>
                      <p className="text-xs text-gray-500">Based on gold rate + making charge. Use as reference.</p>
                    </div>
                  ) : null
                })()}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field label="Stones" value={form.stones} onChange={v => setForm({ ...form, stones: v })} placeholder="0.40 ct Diamond" />
                <Field label="Stock Quantity" value={form.stock_quantity} onChange={v => setForm({ ...form, stock_quantity: v })} type="number" placeholder="100" />
                <Field label="Low Stock Alert" value={form.low_stock_threshold} onChange={v => setForm({ ...form, low_stock_threshold: v })} type="number" placeholder="10" />
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-navy-700 mb-1.5">Product Image</label>
                  <div className="flex items-start gap-3">
                    <input ref={quickImageRef} type="file" accept="image/*" className="hidden" onChange={async e => {
                      const file = e.target.files?.[0]
                      if (!file) return
                      try { const url = await uploadImage(file); if (url) setForm({ ...form, image_url: url }) } catch {}
                      e.target.value = ''
                    }} />
                    {form.image_url ? (
                      <div className="flex items-center gap-3">
                        <img src={form.image_url} alt="" className="w-16 h-16 rounded-lg object-cover border" />
                        <button type="button" onClick={() => quickImageRef.current?.click()} className="text-xs text-navy-700 underline">Change</button>
                        <button type="button" onClick={() => setForm({ ...form, image_url: '' })} className="text-xs text-red-500 underline">Remove</button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => quickImageRef.current?.click()} className="px-4 py-2.5 border-2 border-dashed border-gold-300 rounded-xl text-sm text-gray-600 hover:border-gold-400">Upload image</button>
                    )}
                  </div>
                  <input type="url" value={form.image_url} onChange={e => setForm({ ...form, image_url: e.target.value })} placeholder="Or paste image URL..." className="mt-2 w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-gold-400" />
                </div>
              </div>
              {quickAddError && <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-4 py-2.5">{quickAddError}</p>}
              <div className="flex justify-end">
                <button type="submit" disabled={saving} className="px-6 py-2.5 bg-gold-400 text-navy-900 font-semibold rounded-xl hover:bg-gold-500 disabled:opacity-50 text-sm">{saving ? 'Saving...' : 'Add Product'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ━━━━ EDIT MODAL ━━━━ */}
      {editProduct && editForm && (
        <Modal onClose={() => setEditProduct(null)} title={`Edit: ${editProduct.sku}`}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="SKU" value={editForm.sku} onChange={v => setEditForm({ ...editForm, sku: v })} />
              <Field label="Name" value={editForm.name} onChange={v => setEditForm({ ...editForm, name: v })} />
              <div>
                <label className="block text-sm font-medium text-navy-700 mb-1.5">Category</label>
                <select value={editForm.category} onChange={e => setEditForm({ ...editForm, category: e.target.value })} className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm">
                  {CATEGORIES.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-700 mb-1.5">Karat</label>
                <select value={editForm.karat} onChange={e => setEditForm({ ...editForm, karat: e.target.value })} className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm">
                  {KARATS.map(k => <option key={k}>{k}</option>)}
                </select>
              </div>
              <Field label="Gross Weight (g)" value={editForm.gross_weight_gm} onChange={v => setEditForm({ ...editForm, gross_weight_gm: v })} type="number" step="0.01" />
              <Field label="Net Weight (g)" value={editForm.net_weight_gm} onChange={v => setEditForm({ ...editForm, net_weight_gm: v })} type="number" step="0.01" />
              <Field label="Making Charge (₹)" value={editForm.making_charge} onChange={v => setEditForm({ ...editForm, making_charge: v })} type="number" step="0.01" />
            </div>

            <div className="bg-gold-50 border border-gold-200 rounded-xl p-4">
              <label className="block text-sm font-semibold text-navy-900 mb-1.5">Your Selling Price (₹)</label>
              <input
                type="number"
                step="1"
                min="0"
                value={editForm.selling_price}
                onChange={e => setEditForm({ ...editForm, selling_price: e.target.value })}
                placeholder="Enter the price you want to charge"
                className="w-full px-3 py-2.5 border border-gold-300 rounded-xl text-sm focus:ring-2 focus:ring-gold-400 bg-white text-lg font-semibold"
              />
              <p className="text-xs text-gray-500 mt-1">This is the price retailers will see.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Stones" value={editForm.stones} onChange={v => setEditForm({ ...editForm, stones: v })} />
              <Field label="Stock Quantity" value={editForm.stock_quantity} onChange={v => setEditForm({ ...editForm, stock_quantity: v })} type="number" />
              <Field label="Low Stock Alert" value={editForm.low_stock_threshold} onChange={v => setEditForm({ ...editForm, low_stock_threshold: v })} type="number" />
              <div>
                <label className="block text-sm font-medium text-navy-700 mb-1.5">Status</label>
                <select value={editForm.status} onChange={e => setEditForm({ ...editForm, status: e.target.value })} className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm">
                  <option value="draft">Draft</option>
                  <option value="published">Live</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            {/* Primary image */}
            <div>
              <label className="block text-sm font-medium text-navy-700 mb-1.5">Primary Image</label>
              <div className="flex items-center gap-3">
                <input ref={editImageRef} type="file" accept="image/*" className="hidden" onChange={async e => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  try { const url = await uploadImage(file); if (url) setEditForm({ ...editForm, image_url: url }) } catch {}
                  e.target.value = ''
                }} />
                {editForm.image_url ? (
                  <>
                    <img src={editForm.image_url} alt="" className="w-16 h-16 rounded-lg object-cover border" />
                    <button type="button" onClick={() => editImageRef.current?.click()} className="text-xs text-navy-700 underline">Change</button>
                    <button type="button" onClick={() => setEditForm({ ...editForm, image_url: '' })} className="text-xs text-red-500 underline">Remove</button>
                  </>
                ) : (
                  <button type="button" onClick={() => editImageRef.current?.click()} className="px-3 py-2 border-2 border-dashed border-gold-300 rounded-lg text-sm text-gray-600 hover:border-gold-400">Upload</button>
                )}
              </div>
              <input type="url" value={editForm.image_url} onChange={e => setEditForm({ ...editForm, image_url: e.target.value })} placeholder="Or paste URL" className="mt-2 w-full px-3 py-2 border border-gray-200 rounded-xl text-sm" />
            </div>

            {/* Additional images */}
            <div>
              <label className="block text-sm font-medium text-navy-700 mb-1.5">Additional Images</label>
              <div className="flex flex-wrap gap-2">
                {(productImages[editProduct.id] || []).map(img => (
                  <div key={img.id} className="relative group">
                    <img src={img.image_url} alt="" className="w-16 h-16 rounded-lg object-cover border" />
                    <button type="button" onClick={() => removeProductImage(img.id)} className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-red-500 text-white rounded-full text-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">×</button>
                  </div>
                ))}
                <label className="w-16 h-16 rounded-lg border-2 border-dashed border-gray-200 flex items-center justify-center text-gray-400 cursor-pointer hover:border-gold-400 hover:text-gold-500 transition-colors">
                  <input type="file" accept="image/*" className="hidden" onChange={async e => {
                    const file = e.target.files?.[0]
                    if (file) await addProductImage(editProduct.id, file)
                    e.target.value = ''
                  }} />
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                </label>
              </div>
            </div>

            {editError && <p className="text-sm text-red-600">{editError}</p>}
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setEditProduct(null)} className="px-4 py-2 text-sm text-gray-600 hover:text-navy-900">Cancel</button>
              <button type="button" onClick={saveEdit} disabled={editSaving} className="px-5 py-2 bg-gold-400 text-navy-900 font-semibold rounded-xl text-sm hover:bg-gold-500 disabled:opacity-50">{editSaving ? 'Saving...' : 'Save Changes'}</button>
            </div>
          </div>
        </Modal>
      )}

      {/* ━━━━ STOCK ADJUST MODAL ━━━━ */}
      {stockProduct && (
        <Modal onClose={() => setStockProduct(null)} title={`Adjust Stock: ${stockProduct.sku}`}>
          <div className="space-y-4">
            <p className="text-sm text-gray-600">Current stock: <strong className="text-navy-900">{stockProduct.stock_quantity ?? 'Not tracked'}</strong></p>
            <div className="flex gap-2">
              {[{ v: 'in', l: 'Stock In (+)', c: 'bg-green-50 text-green-700 border-green-200' }, { v: 'out', l: 'Stock Out (−)', c: 'bg-red-50 text-red-700 border-red-200' }, { v: 'adjustment', l: 'Adjustment', c: 'bg-blue-50 text-blue-700 border-blue-200' }].map(t => (
                <button key={t.v} type="button" onClick={() => setStockType(t.v)} className={`flex-1 py-2 text-xs font-medium rounded-lg border transition-colors ${stockType === t.v ? t.c : 'bg-white text-gray-500 border-gray-200'}`}>{t.l}</button>
              ))}
            </div>
            <Field label="Quantity" value={stockQty} onChange={setStockQty} type="number" placeholder="Enter quantity" required />
            <Field label="Reason (optional)" value={stockReason} onChange={setStockReason} placeholder="e.g. New batch received" />
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setStockProduct(null)} className="px-4 py-2 text-sm text-gray-600">Cancel</button>
              <button type="button" onClick={saveStockAdjust} disabled={stockSaving || !stockQty} className="px-5 py-2 bg-gold-400 text-navy-900 font-semibold rounded-xl text-sm hover:bg-gold-500 disabled:opacity-50">{stockSaving ? 'Saving...' : 'Update Stock'}</button>
            </div>
          </div>
        </Modal>
      )}

      {/* ━━━━ DELETE CONFIRM ━━━━ */}
      {deleteConfirm && (
        <Modal onClose={() => setDeleteConfirm(null)} title="Delete Product">
          <p className="text-sm text-gray-600 mb-4">Are you sure you want to permanently delete <strong>"{deleteConfirm.name}"</strong> ({deleteConfirm.sku})? This cannot be undone. Consider archiving instead.</p>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => { archiveProduct(deleteConfirm); setDeleteConfirm(null) }} className="px-4 py-2 text-sm text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50">Archive Instead</button>
            <button type="button" onClick={() => confirmDelete(deleteConfirm)} className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 font-medium">Delete Permanently</button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function Field({ label, value, onChange, type = 'text', placeholder, required, step, disabled }) {
  return (
    <div>
      <label className="block text-sm font-medium text-navy-700 mb-1.5">{label}</label>
      <input type={type} step={step} value={value} onChange={e => onChange(e.target.value)} required={required} disabled={disabled} placeholder={placeholder} className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-gold-400 disabled:bg-gray-50 disabled:text-gray-500" />
    </div>
  )
}

function Modal({ onClose, title, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-semibold text-navy-900">{title}</h2>
          <button type="button" onClick={onClose} className="p-1 text-gray-400 hover:text-navy-900 rounded-lg">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
