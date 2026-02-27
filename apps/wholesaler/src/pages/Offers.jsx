import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'

const OFFER_TYPES = ['percentage', 'flat', 'waiver']
const CATEGORIES_OFFER = ['All', 'Ring', 'Earrings', 'Necklace', 'Bracelet', 'Pendant', 'Bangle', 'Chain', 'Other']
const TIERS = [
  { value: '', label: 'All Clients' },
  { value: 'silver', label: 'Silver Tier Only' },
  { value: 'gold', label: 'Gold Tier Only' },
  { value: 'platinum', label: 'Platinum Tier Only' },
]

export default function Offers() {
  const [offers, setOffers] = useState([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('active')
  const [userId, setUserId] = useState(null)
  const [toast, setToast] = useState(null)

  const [showForm, setShowForm] = useState(false)
  const [editOffer, setEditOffer] = useState(null)
  const [deleteConfirm, setDeleteConfirm] = useState(null)
  const [form, setForm] = useState({ name: '', type: 'percentage', value: '', category: 'All', min_order: '', start_date: '', end_date: '', client_tier: '', is_active: true })
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  function showToast(msg) { setToast(msg); setTimeout(() => setToast(null), 3000) }

  const loadOffers = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    setUserId(user?.id)
    const { data } = await supabase.from('offers').select('*').eq('wholesaler_id', user.id).order('created_at', { ascending: false })
    setOffers(data ?? [])
    setLoading(false)
  }, [])

  useEffect(() => { loadOffers() }, [loadOffers])

  useEffect(() => {
    const channel = supabase.channel('wholesaler-offers-live').on('postgres_changes', { event: '*', schema: 'public', table: 'offers' }, () => loadOffers()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [loadOffers])

  const filtered = offers.filter(o => {
    if (tab === 'active') return o.status === 'active' && o.is_active !== false
    if (tab === 'inactive') return o.is_active === false
    if (tab === 'expired') return o.status === 'expired'
    return true
  })

  function openCreate() {
    setForm({ name: '', type: 'percentage', value: '', category: 'All', min_order: '', start_date: '', end_date: '', client_tier: '', is_active: true })
    setEditOffer(null)
    setFormError('')
    setShowForm(true)
  }

  function openEdit(offer) {
    setForm({
      name: offer.name || '',
      type: offer.type || 'percentage',
      value: offer.value ?? '',
      category: offer.category || 'All',
      min_order: offer.min_order ?? '',
      start_date: offer.start_date || '',
      end_date: offer.end_date || '',
      client_tier: offer.client_tier || '',
      is_active: offer.is_active !== false,
    })
    setEditOffer(offer)
    setFormError('')
    setShowForm(true)
  }

  function openDuplicate(offer) {
    setForm({
      name: `${offer.name} (Copy)`,
      type: offer.type || 'percentage',
      value: offer.value ?? '',
      category: offer.category || 'All',
      min_order: offer.min_order ?? '',
      start_date: '',
      end_date: '',
      client_tier: offer.client_tier || '',
      is_active: true,
    })
    setEditOffer(null)
    setFormError('')
    setShowForm(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    setFormError('')
    const value = Number(form.value)
    const minOrder = Number(form.min_order) || 0
    if (!form.name.trim()) { setFormError('Offer name is required'); return }
    if (isNaN(value) || value < 0) { setFormError('Invalid value'); return }
    if (!form.start_date || !form.end_date) { setFormError('Start and end date required'); return }
    if (new Date(form.end_date) < new Date(form.start_date)) { setFormError('End date must be after start date'); return }
    setSaving(true)
    const data = {
      name: form.name.trim(),
      type: form.type,
      value,
      category: form.category,
      min_order: minOrder,
      start_date: form.start_date,
      end_date: form.end_date,
      client_tier: form.client_tier || null,
      is_active: form.is_active,
      status: new Date(form.end_date) >= new Date() ? 'active' : 'expired',
    }
    let error
    if (editOffer) {
      const res = await supabase.from('offers').update(data).eq('id', editOffer.id)
      error = res.error
    } else {
      const res = await supabase.from('offers').insert({ ...data, wholesaler_id: userId })
      error = res.error
    }
    setSaving(false)
    if (error) { setFormError(error.message); return }
    showToast(editOffer ? 'Offer updated' : 'Offer created')
    setShowForm(false)
    setEditOffer(null)
    loadOffers()
  }

  async function handleDelete() {
    if (!deleteConfirm) return
    await supabase.from('offers').delete().eq('id', deleteConfirm.id)
    showToast('Offer deleted')
    setDeleteConfirm(null)
    loadOffers()
  }

  async function toggleActive(offer) {
    const newActive = offer.is_active === false ? true : false
    await supabase.from('offers').update({ is_active: newActive }).eq('id', offer.id)
    showToast(newActive ? 'Offer activated' : 'Offer deactivated')
    loadOffers()
  }

  const activeCount = offers.filter(o => o.status === 'active' && o.is_active !== false).length
  const totalRedemptions = offers.reduce((s, o) => s + (o.used_count || 0), 0)

  return (
    <div className="space-y-6">
      {toast && <div className="fixed top-4 right-4 z-50 bg-navy-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium">{toast}</div>}

      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-navy-900">Offers</h1>
          <p className="text-sm text-gray-500 mt-0.5">Create deals and discounts for your retailers</p>
        </div>
        <button onClick={openCreate} className="px-5 py-2.5 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 font-semibold rounded-xl text-sm hover:shadow-lg transition-all flex items-center gap-2">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
          Create Offer
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Active Offers', value: activeCount },
          { label: 'Inactive', value: offers.filter(o => o.is_active === false).length },
          { label: 'Total Redemptions', value: totalRedemptions },
          { label: 'All Offers', value: offers.length },
        ].map((s, i) => (
          <div key={i} className="bg-white rounded-2xl border border-gray-100 p-5">
            <p className="text-xs text-gray-500 mb-1">{s.label}</p>
            <p className="text-2xl font-bold text-navy-900">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 w-fit">
        {['active', 'inactive', 'expired', 'all'].map(t => (
          <button key={t} onClick={() => setTab(t)} className={`px-5 py-2 rounded-lg text-sm font-medium capitalize transition-all ${tab === t ? 'bg-white text-navy-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>{t}</button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><div className="w-10 h-10 border-4 border-gold-500 border-t-transparent rounded-full animate-spin" /></div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-gray-500">No offers {tab !== 'all' ? `(${tab})` : ''}. Create one above.</div>
      ) : (
        <div className="space-y-4">
          {filtered.map(o => (
            <div key={o.id} className={`bg-white rounded-2xl border border-gray-100 p-5 hover:shadow-md transition-shadow ${o.is_active === false ? 'opacity-60' : ''}`}>
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-4">
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${o.status === 'active' && o.is_active !== false ? 'bg-emerald-50' : 'bg-gray-50'}`}>
                    {o.type === 'percentage' ? <span className={`text-lg font-bold ${o.status === 'active' && o.is_active !== false ? 'text-emerald-600' : 'text-gray-400'}`}>{o.value}%</span> : o.type === 'flat' ? <span className={`text-sm font-bold ${o.status === 'active' && o.is_active !== false ? 'text-emerald-600' : 'text-gray-400'}`}>₹{Number(o.value).toLocaleString('en-IN')}</span> : <span className={`text-sm font-bold ${o.status === 'active' && o.is_active !== false ? 'text-emerald-600' : 'text-gray-400'}`}>MC</span>}
                  </div>
                  <div>
                    <h3 className="font-semibold text-navy-900">{o.name}</h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {o.type === 'percentage' ? `${o.value}% off` : o.type === 'flat' ? `₹${Number(o.value).toLocaleString('en-IN')} flat` : 'Making charge waiver'} on {o.category}
                      {o.min_order > 0 && ` • Min ₹${(Number(o.min_order) / 1000).toFixed(0)}K`}
                      {o.client_tier && <span className="ml-1 text-purple-600">• {o.client_tier} tier</span>}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="text-xs text-gray-500">{o.start_date} → {o.end_date}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{o.used_count ?? 0} redemptions</p>
                  </div>
                  <span className={`px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${o.status === 'active' && o.is_active !== false ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : o.is_active === false ? 'bg-yellow-50 text-yellow-700 border border-yellow-200' : 'bg-gray-50 text-gray-500 border border-gray-200'}`}>
                    {o.is_active === false ? 'Inactive' : o.status}
                  </span>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => openEdit(o)} className="p-1.5 text-gray-400 hover:text-navy-900 rounded" title="Edit">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                    </button>
                    <button type="button" onClick={() => openDuplicate(o)} className="p-1.5 text-gray-400 hover:text-navy-900 rounded" title="Duplicate">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                    </button>
                    <button type="button" onClick={() => toggleActive(o)} className="p-1.5 text-gray-400 hover:text-yellow-600 rounded" title={o.is_active === false ? 'Activate' : 'Deactivate'}>
                      {o.is_active === false ? (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                      ) : (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" /></svg>
                      )}
                    </button>
                    <button type="button" onClick={() => setDeleteConfirm(o)} className="p-1.5 text-gray-400 hover:text-red-600 rounded" title="Delete">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {showForm && (
        <Modal onClose={() => { setShowForm(false); setEditOffer(null) }} title={editOffer ? 'Edit Offer' : 'Create New Offer'}>
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="text-xs font-medium text-gray-700 block mb-1.5">Offer Name *</label>
              <input required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Summer Sale" className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-gold-400" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1.5">Discount Type</label>
                <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))} className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm">
                  {OFFER_TYPES.map(t => <option key={t} value={t}>{t === 'percentage' ? 'Percentage' : t === 'flat' ? 'Flat Amount' : 'Making Charge Waiver'}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1.5">Value *</label>
                <input type="number" step="0.01" min={0} required value={form.value} onChange={e => setForm(f => ({ ...f, value: e.target.value }))} placeholder={form.type === 'percentage' ? 'e.g. 10' : 'e.g. 500'} className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-gold-400" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1.5">Start Date *</label>
                <input type="date" required value={form.start_date} onChange={e => setForm(f => ({ ...f, start_date: e.target.value }))} className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-gold-400" />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1.5">End Date *</label>
                <input type="date" required value={form.end_date} onChange={e => setForm(f => ({ ...f, end_date: e.target.value }))} className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-gold-400" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1.5">Category</label>
                <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm">
                  {CATEGORIES_OFFER.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1.5">Client Tier</label>
                <select value={form.client_tier} onChange={e => setForm(f => ({ ...f, client_tier: e.target.value }))} className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm">
                  {TIERS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-700 block mb-1.5">Min Order Value (₹)</label>
              <input type="number" min={0} value={form.min_order} onChange={e => setForm(f => ({ ...f, min_order: e.target.value }))} placeholder="e.g. 100000" className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-gold-400" />
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.is_active} onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))} className="w-4 h-4 rounded border-gray-300 text-gold-500 focus:ring-gold-400" />
              <span className="text-sm text-gray-700">Offer is active</span>
            </label>
            {formError && <p className="text-sm text-red-600">{formError}</p>}
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => { setShowForm(false); setEditOffer(null) }} className="flex-1 py-2.5 border border-gray-200 text-gray-600 rounded-xl text-sm font-medium hover:bg-gray-50">Cancel</button>
              <button type="submit" disabled={saving} className="flex-1 py-2.5 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 rounded-xl text-sm font-semibold hover:shadow-lg transition-all disabled:opacity-50">{saving ? 'Saving...' : editOffer ? 'Save Changes' : 'Create Offer'}</button>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete Confirm */}
      {deleteConfirm && (
        <Modal onClose={() => setDeleteConfirm(null)} title="Delete Offer">
          <p className="text-sm text-gray-600 mb-4">Are you sure you want to delete <strong>"{deleteConfirm.name}"</strong>? This cannot be undone.</p>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setDeleteConfirm(null)} className="px-4 py-2 text-sm text-gray-600">Cancel</button>
            <button type="button" onClick={handleDelete} className="px-4 py-2 bg-red-600 text-white rounded-xl text-sm font-semibold hover:bg-red-700">Delete</button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function Modal({ onClose, title, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-semibold text-navy-900">{title}</h2>
          <button type="button" onClick={onClose} className="p-1 text-gray-400 hover:text-navy-900">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
