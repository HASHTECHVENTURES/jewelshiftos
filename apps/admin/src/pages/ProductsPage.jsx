import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../context/ToastContext'

export default function ProductsPage() {
  const { showToast } = useToast()
  const [tab, setTab] = useState('wholesale')
  const [list, setList] = useState([])
  const [retailList, setRetailList] = useState([])
  const [profiles, setProfiles] = useState({})
  const [retailerProfiles, setRetailerProfiles] = useState({})
  const [loading, setLoading] = useState(true)
  const [filterStatus, setFilterStatus] = useState('')
  const [filterWholesaler, setFilterWholesaler] = useState('')
  const [filterRetailer, setFilterRetailer] = useState('')
  const [filterFlagged, setFilterFlagged] = useState('')
  const [wholesalerOptions, setWholesalerOptions] = useState([])
  const [retailerOptions, setRetailerOptions] = useState([])
  const [flagModal, setFlagModal] = useState(null)
  const [flagReason, setFlagReason] = useState('')
  const [adminNotes, setAdminNotes] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    load()
  }, [filterStatus, filterWholesaler, filterRetailer, filterFlagged, tab])

  useEffect(() => {
    const channel = supabase.channel('admin-products-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'retail_products' }, () => load())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [filterStatus, filterWholesaler, filterRetailer, filterFlagged, tab])

  async function load() {
    setLoading(true)
    const { data: wholesalers } = await supabase.from('profiles').select('id, company, email').eq('role', 'wholesaler')
    setWholesalerOptions(wholesalers || [])
    const profileMap = Object.fromEntries((wholesalers || []).map((p) => [p.id, p.company || p.email]))
    setProfiles(profileMap)

    let q = supabase.from('products').select('*').order('created_at', { ascending: false })
    if (filterStatus) q = q.eq('status', filterStatus)
    if (filterWholesaler) q = q.eq('wholesaler_id', filterWholesaler)
    if (filterFlagged === 'flagged') q = q.eq('is_flagged', true)
    if (filterFlagged === 'clean') q = q.eq('is_flagged', false)
    const { data } = await q
    setList(data || [])

    const { data: retailers } = await supabase.from('profiles').select('id, company, email').eq('role', 'retailer')
    setRetailerOptions(retailers || [])
    const retailerMap = Object.fromEntries((retailers || []).map((p) => [p.id, p.company || p.email]))
    setRetailerProfiles(retailerMap)
    let rq = supabase.from('retail_products').select('*').order('created_at', { ascending: false })
    if (filterStatus) rq = rq.eq('status', filterStatus)
    if (filterRetailer) rq = rq.eq('retailer_id', filterRetailer)
    if (filterFlagged === 'flagged') rq = rq.eq('is_flagged', true)
    if (filterFlagged === 'clean') rq = rq.eq('is_flagged', false)
    const { data: retailData } = await rq
    setRetailList(retailData || [])
    setLoading(false)
  }

  function openFlagModal(product, type) {
    setFlagModal({ product, type })
    setFlagReason(product.flag_reason || '')
    setAdminNotes(product.admin_notes || '')
  }

  async function handleFlag() {
    if (!flagModal) return
    setSaving(true)
    const table = flagModal.type === 'wholesale' ? 'products' : 'retail_products'
    const { error } = await supabase.from(table).update({
      is_flagged: true,
      flag_reason: flagReason,
      admin_notes: adminNotes,
    }).eq('id', flagModal.product.id)
    if (error) {
      showToast('Error: ' + error.message, 'error')
    } else {
      const { logActivity } = await import('../lib/activityLog')
      logActivity('Product flagged', 'product', flagModal.product.id, { flag_reason: flagReason }).catch(() => {})
      showToast('Product flagged', 'success')
      load()
    }
    setFlagModal(null)
    setSaving(false)
  }

  async function handleUnflag(productId, type) {
    const table = type === 'wholesale' ? 'products' : 'retail_products'
    await supabase.from(table).update({ is_flagged: false, flag_reason: null }).eq('id', productId)
    const { logActivity } = await import('../lib/activityLog')
    logActivity('Product unflagged', 'product', productId).catch(() => {})
    showToast('Product unflagged', 'success')
    load()
  }

  async function forceUnpublish(productId, type) {
    const table = type === 'wholesale' ? 'products' : 'retail_products'
    await supabase.from(table).update({ status: 'draft' }).eq('id', productId)
    const { logActivity } = await import('../lib/activityLog')
    logActivity('Product force unpublished', 'product', productId).catch(() => {})
    showToast('Product unpublished', 'success')
    load()
  }

  function exportCSV() {
    if (tab === 'wholesale') {
      const headers = ['SKU', 'Name', 'Wholesaler', 'Category', 'Status', 'Stock', 'Created']
      const rows = list.map((p) => [p.sku, p.name, profiles[p.wholesaler_id] ?? p.wholesaler_id, p.category, p.status, p.stock_quantity ?? '—', p.created_at ?? ''])
      const csv = [headers.join(','), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n')
      const blob = new Blob([csv], { type: 'text/csv' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `products-wholesale-${new Date().toISOString().slice(0, 10)}.csv`
      a.click()
      URL.revokeObjectURL(a.href)
    } else {
      const headers = ['SKU', 'Name', 'Retailer', 'Category', 'Karat', 'Status', 'Stock', 'Created']
      const rows = retailList.map((p) => [p.sku ?? '', p.name, retailerProfiles[p.retailer_id] ?? p.retailer_id, p.category, p.karat, p.status, p.stock_quantity ?? '—', p.created_at ?? ''])
      const csv = [headers.join(','), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n')
      const blob = new Blob([csv], { type: 'text/csv' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `products-retail-${new Date().toISOString().slice(0, 10)}.csv`
      a.click()
      URL.revokeObjectURL(a.href)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-semibold text-slate-800">Products</h2>
        <button onClick={exportCSV} className="px-3 py-1.5 bg-slate-200 text-slate-700 rounded text-sm hover:bg-slate-300">Export CSV</button>
      </div>
      <div className="flex gap-2 border-b border-slate-200">
        <button type="button" onClick={() => setTab('wholesale')} className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${tab === 'wholesale' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-600 hover:text-slate-800'}`}>Wholesale</button>
        <button type="button" onClick={() => setTab('retail')} className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${tab === 'retail' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-600 hover:text-slate-800'}`}>Retail</button>
      </div>
      <div className="flex flex-wrap gap-3">
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm">
          <option value="">All statuses</option>
          <option value="draft">draft</option>
          <option value="published">published</option>
        </select>
        <select value={filterFlagged} onChange={(e) => setFilterFlagged(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm">
          <option value="">All products</option>
          <option value="flagged">Flagged</option>
          <option value="clean">Not flagged</option>
        </select>
        {tab === 'wholesale' && (
          <select value={filterWholesaler} onChange={(e) => setFilterWholesaler(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm min-w-[180px]">
            <option value="">All wholesalers</option>
            {wholesalerOptions.map((w) => <option key={w.id} value={w.id}>{w.company || w.email}</option>)}
          </select>
        )}
        {tab === 'retail' && (
          <select value={filterRetailer} onChange={(e) => setFilterRetailer(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm min-w-[180px]">
            <option value="">All retailers</option>
            {retailerOptions.map((r) => <option key={r.id} value={r.id}>{r.company || r.email}</option>)}
          </select>
        )}
      </div>
      {loading ? (
        <div className="bg-white rounded-lg shadow border border-slate-200 p-8">
          <div className="h-6 w-32 bg-slate-200 animate-pulse rounded mb-4" />
          <div className="space-y-2">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-10 bg-slate-100 animate-pulse rounded" />
            ))}
          </div>
        </div>
      ) : tab === 'wholesale' ? (
        <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">SKU</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Name</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Wholesaler</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Category</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Status</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Flag</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Stock</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.map((p) => (
                  <tr key={p.id} className={`border-t border-slate-100 hover:bg-slate-50 ${p.is_flagged ? 'bg-red-50' : ''}`}>
                    <td className="px-4 py-2 font-mono text-slate-800">{p.sku}</td>
                    <td className="px-4 py-2 text-slate-800">{p.name}</td>
                    <td className="px-4 py-2 text-slate-700">{profiles[p.wholesaler_id] || '—'}</td>
                    <td className="px-4 py-2 text-slate-600">{p.category}</td>
                    <td className="px-4 py-2"><span className={`px-2 py-0.5 rounded text-xs ${p.status === 'published' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>{p.status}</span></td>
                    <td className="px-4 py-2">
                      {p.is_flagged ? (
                        <span className="px-2 py-0.5 rounded text-xs bg-red-100 text-red-800" title={p.flag_reason}>Flagged</span>
                      ) : (
                        <span className="text-slate-400 text-xs">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-slate-600">{p.stock_quantity != null ? p.stock_quantity : '—'}</td>
                    <td className="px-4 py-2 space-x-2">
                      {p.is_flagged ? (
                        <button type="button" onClick={() => handleUnflag(p.id, 'wholesale')} className="text-xs text-emerald-600 hover:underline">Unflag</button>
                      ) : (
                        <button type="button" onClick={() => openFlagModal(p, 'wholesale')} className="text-xs text-amber-600 hover:underline">Flag</button>
                      )}
                      {p.status === 'published' && (
                        <button type="button" onClick={() => forceUnpublish(p.id, 'wholesale')} className="text-xs text-red-600 hover:underline">Unpublish</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {list.length === 0 && <p className="p-4 text-slate-500">No products match.</p>}
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">SKU</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Name</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Retailer</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Category</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Karat</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Status</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Flag</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Stock</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Actions</th>
                </tr>
              </thead>
              <tbody>
                {retailList.map((p) => (
                  <tr key={p.id} className={`border-t border-slate-100 hover:bg-slate-50 ${p.is_flagged ? 'bg-red-50' : ''}`}>
                    <td className="px-4 py-2 font-mono text-slate-800">{p.sku || '—'}</td>
                    <td className="px-4 py-2 text-slate-800">{p.name}</td>
                    <td className="px-4 py-2 text-slate-700">{retailerProfiles[p.retailer_id] || '—'}</td>
                    <td className="px-4 py-2 text-slate-600">{p.category}</td>
                    <td className="px-4 py-2 text-slate-600">{p.karat || '—'}</td>
                    <td className="px-4 py-2"><span className={`px-2 py-0.5 rounded text-xs ${p.status === 'published' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>{p.status}</span></td>
                    <td className="px-4 py-2">
                      {p.is_flagged ? (
                        <span className="px-2 py-0.5 rounded text-xs bg-red-100 text-red-800" title={p.flag_reason}>Flagged</span>
                      ) : (
                        <span className="text-slate-400 text-xs">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-slate-600">{p.stock_quantity != null ? p.stock_quantity : '—'}</td>
                    <td className="px-4 py-2 space-x-2">
                      {p.is_flagged ? (
                        <button type="button" onClick={() => handleUnflag(p.id, 'retail')} className="text-xs text-emerald-600 hover:underline">Unflag</button>
                      ) : (
                        <button type="button" onClick={() => openFlagModal(p, 'retail')} className="text-xs text-amber-600 hover:underline">Flag</button>
                      )}
                      {p.status === 'published' && (
                        <button type="button" onClick={() => forceUnpublish(p.id, 'retail')} className="text-xs text-red-600 hover:underline">Unpublish</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {retailList.length === 0 && <p className="p-4 text-slate-500">No retail products match.</p>}
        </div>
      )}

      {flagModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setFlagModal(null)}>
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold text-slate-800 mb-4">Flag product</h3>
            <p className="text-sm text-slate-600 mb-3">{flagModal.product.name}</p>
            <div className="space-y-3">
              <div>
                <label className="block text-sm text-slate-600 mb-1">Reason for flagging</label>
                <input type="text" value={flagReason} onChange={(e) => setFlagReason(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" placeholder="e.g. Policy violation" />
              </div>
              <div>
                <label className="block text-sm text-slate-600 mb-1">Admin notes (optional)</label>
                <textarea value={adminNotes} onChange={(e) => setAdminNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" rows={3} placeholder="Internal notes..." />
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setFlagModal(null)} className="px-4 py-2 text-slate-700 hover:bg-slate-100 rounded-lg text-sm">Cancel</button>
              <button type="button" onClick={handleFlag} disabled={saving || !flagReason} className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50 text-sm">{saving ? 'Saving...' : 'Flag product'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
