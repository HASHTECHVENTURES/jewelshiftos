import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'

const TIERS = ['Silver', 'Gold', 'Platinum']
const PAYMENT_TERMS = [
  { value: 'cod', label: 'Cash on Delivery' },
  { value: 'net7', label: 'Net 7 Days' },
  { value: 'net15', label: 'Net 15 Days' },
  { value: 'net30', label: 'Net 30 Days' },
  { value: 'net60', label: 'Net 60 Days' },
]

export default function Clients() {
  const [clients, setClients] = useState([])
  const [orders, setOrders] = useState([])
  const [profiles, setProfiles] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [userId, setUserId] = useState(null)

  const [showAddModal, setShowAddModal] = useState(false)
  const [editClient, setEditClient] = useState(null)
  const [detailClient, setDetailClient] = useState(null)
  const [deleteConfirm, setDeleteConfirm] = useState(null)

  const [form, setForm] = useState({ business_name: '', email: '', phone: '', city: '', tier: 'Silver', credit_limit: '', payment_terms: 'cod', notes: '' })
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [toast, setToast] = useState(null)

  function showToast(msg) { setToast(msg); setTimeout(() => setToast(null), 3000) }

  const loadClients = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    setUserId(user?.id)
    const [{ data: clientsData }, { data: ordersData }, { data: profilesData }] = await Promise.all([
      supabase.from('wholesaler_clients').select('*').eq('wholesaler_id', user.id).order('created_at', { ascending: false }),
      supabase.from('orders').select('*, order_items(*, products(*))'),
      supabase.from('profiles').select('id, email, name, company'),
    ])
    setClients(clientsData ?? [])
    const wo = (ordersData ?? []).filter(o => o.order_items?.some(i => i.products?.wholesaler_id === user.id))
    setOrders(wo)
    setProfiles(profilesData ?? [])
    setLoading(false)
  }, [])

  useEffect(() => { loadClients() }, [loadClients])

  useEffect(() => {
    const channel = supabase.channel('wholesaler-clients-live').on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => loadClients()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [loadClients])

  const filtered = clients.filter(c => {
    if (filter === 'active' && c.status !== 'active') return false
    if (filter === 'inactive' && c.status !== 'inactive') return false
    if (search) {
      const q = search.toLowerCase()
      if (!(c.business_name?.toLowerCase().includes(q) || c.city?.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q))) return false
    }
    return true
  })

  function openAdd() {
    setForm({ business_name: '', email: '', phone: '', city: '', tier: 'Silver', credit_limit: '', payment_terms: 'cod', notes: '' })
    setFormError('')
    setShowAddModal(true)
  }

  function openEdit(client) {
    setForm({
      business_name: client.business_name || '',
      email: client.email || '',
      phone: client.phone || '',
      city: client.city || '',
      tier: client.tier || 'Silver',
      credit_limit: client.credit_limit ?? '',
      payment_terms: client.payment_terms || 'cod',
      notes: client.notes || '',
    })
    setFormError('')
    setEditClient(client)
  }

  async function handleSave(e) {
    e.preventDefault()
    setFormError('')
    setSaving(true)
    const data = {
      business_name: form.business_name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim() || null,
      city: form.city.trim() || null,
      tier: form.tier,
      credit_limit: form.credit_limit === '' ? 0 : Number(form.credit_limit),
      payment_terms: form.payment_terms,
      notes: form.notes.trim() || null,
    }
    let error
    if (editClient) {
      const res = await supabase.from('wholesaler_clients').update(data).eq('id', editClient.id)
      error = res.error
    } else {
      const res = await supabase.from('wholesaler_clients').insert({ ...data, wholesaler_id: userId, status: 'active' })
      error = res.error
    }
    setSaving(false)
    if (error) { setFormError(error.message); return }
    showToast(editClient ? 'Client updated' : 'Client added')
    setShowAddModal(false)
    setEditClient(null)
    loadClients()
  }

  async function handleDelete() {
    if (!deleteConfirm) return
    await supabase.from('wholesaler_clients').delete().eq('id', deleteConfirm.id)
    showToast('Client deleted')
    setDeleteConfirm(null)
    if (detailClient?.id === deleteConfirm.id) setDetailClient(null)
    loadClients()
  }

  async function toggleStatus(client) {
    const newStatus = client.status === 'active' ? 'inactive' : 'active'
    await supabase.from('wholesaler_clients').update({ status: newStatus }).eq('id', client.id)
    showToast(`Client ${newStatus === 'active' ? 'activated' : 'deactivated'}`)
    loadClients()
  }

  const pm = Object.fromEntries((profiles || []).map(p => [p.id, p]))

  function getClientOrders(client) {
    return orders.filter(o => {
      const profile = pm[o.user_id]
      return profile?.email?.toLowerCase() === client.email?.toLowerCase()
    })
  }

  function getClientRevenue(client) {
    return getClientOrders(client).reduce((s, o) => s + (o.order_items?.reduce((s2, it) => s2 + (it.unit_price_at_order || 0) * (it.quantity || 0), 0) || 0), 0)
  }

  const totalRevenue = clients.reduce((s, c) => s + getClientRevenue(c), 0)
  const topClient = [...clients].sort((a, b) => getClientRevenue(b) - getClientRevenue(a))[0]

  function exportCSV() {
    if (clients.length === 0) return
    const headers = ['Business Name', 'Email', 'Phone', 'City', 'Tier', 'Credit Limit', 'Payment Terms', 'Status', 'Revenue', 'Notes']
    const rows = clients.map(c => [
      c.business_name, c.email, c.phone || '', c.city || '', c.tier,
      c.credit_limit || 0, PAYMENT_TERMS.find(p => p.value === c.payment_terms)?.label || c.payment_terms,
      c.status, getClientRevenue(c), c.notes || ''
    ])
    const csv = [headers, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `clients-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    showToast('Clients exported')
  }

  return (
    <div className="space-y-5">
      {toast && <div className="fixed top-4 right-4 z-50 bg-navy-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium">{toast}</div>}

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-display font-bold text-navy-900">Clients</h1>
          <p className="text-sm text-gray-500 mt-0.5">Manage your retailer relationships</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={exportCSV} className="px-4 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-medium hover:bg-gray-50 flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
            Export
          </button>
          <button onClick={openAdd} className="px-5 py-2.5 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 font-semibold rounded-xl text-sm hover:shadow-lg transition-all flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
            Add Client
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex-1 relative min-w-[200px]">
          <svg className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
          <input type="text" placeholder="Search by name, city, or email..." value={search} onChange={e => setSearch(e.target.value)} className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-gold-400" />
        </div>
        {['all', 'active', 'inactive'].map(f => (
          <button key={f} onClick={() => setFilter(f)} className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-all capitalize ${filter === f ? 'bg-navy-900 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:border-gray-300'}`}>{f}</button>
        ))}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Clients', value: clients.length },
          { label: 'Active', value: clients.filter(c => c.status === 'active').length },
          { label: 'Top Client', value: topClient?.business_name || '—' },
          { label: 'Total Revenue', value: totalRevenue >= 100000 ? `₹${(totalRevenue / 100000).toFixed(1)}L` : totalRevenue > 0 ? `₹${totalRevenue.toLocaleString('en-IN')}` : '—' },
        ].map((s, i) => (
          <div key={i} className="bg-white rounded-xl border border-gray-100 px-5 py-4">
            <p className="text-xs text-gray-500">{s.label}</p>
            <p className="text-lg font-bold text-navy-900 truncate">{s.value}</p>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><div className="w-10 h-10 border-4 border-gold-500 border-t-transparent rounded-full animate-spin" /></div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-gray-500">
          {clients.length === 0 ? 'No clients yet. Add your first client above.' : 'No clients match your search.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map(c => {
            const revenue = getClientRevenue(c)
            const orderCount = getClientOrders(c).length
            return (
              <div key={c.id} className="bg-white rounded-2xl border border-gray-100 p-5 hover:shadow-md transition-all">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3 cursor-pointer" onClick={() => setDetailClient(c)}>
                    <div className="w-11 h-11 rounded-full bg-gradient-to-br from-navy-800 to-navy-900 flex items-center justify-center overflow-hidden">
                      <img src={`https://api.dicebear.com/7.x/initials/svg?seed=${c.business_name}`} alt="" className="w-full h-full" />
                    </div>
                    <div>
                      <p className="font-semibold text-navy-900 text-sm hover:text-gold-600">{c.business_name}</p>
                      <p className="text-xs text-gray-500">{c.city || c.email}</p>
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${c.tier === 'Platinum' ? 'bg-purple-50 text-purple-700 border border-purple-200' : c.tier === 'Gold' ? 'bg-gold-50 text-gold-700 border border-gold-200' : 'bg-gray-50 text-gray-600 border border-gray-200'}`}>{c.tier}</span>
                </div>
                <div className="space-y-1 mb-3">
                  <p className="text-xs text-gray-500">{c.email}</p>
                  {c.phone && <p className="text-xs text-gray-500">{c.phone}</p>}
                  <div className="flex items-center gap-3 text-xs text-gray-500">
                    <span>{orderCount} orders</span>
                    <span>•</span>
                    <span>₹{revenue.toLocaleString('en-IN')}</span>
                  </div>
                  {c.credit_limit > 0 && <p className="text-xs text-gray-400">Credit: ₹{c.credit_limit.toLocaleString('en-IN')}</p>}
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                  <button type="button" onClick={() => toggleStatus(c)} className={`flex items-center gap-1.5 text-xs font-medium ${c.status === 'active' ? 'text-emerald-600' : 'text-gray-400'}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${c.status === 'active' ? 'bg-emerald-500' : 'bg-gray-300'}`} />
                    {c.status === 'active' ? 'Active' : 'Inactive'}
                  </button>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => setDetailClient(c)} className="p-1.5 text-gray-400 hover:text-navy-900 rounded" title="View details">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                    </button>
                    <button type="button" onClick={() => openEdit(c)} className="p-1.5 text-gray-400 hover:text-navy-900 rounded" title="Edit">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                    </button>
                    <button type="button" onClick={() => setDeleteConfirm(c)} className="p-1.5 text-gray-400 hover:text-red-600 rounded" title="Delete">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Add/Edit Modal */}
      {(showAddModal || editClient) && (
        <Modal onClose={() => { setShowAddModal(false); setEditClient(null) }} title={editClient ? 'Edit Client' : 'Add New Client'}>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Business Name *" value={form.business_name} onChange={v => setForm(f => ({ ...f, business_name: v }))} required />
              <Field label="Email *" type="email" value={form.email} onChange={v => setForm(f => ({ ...f, email: v }))} required />
              <Field label="Phone" value={form.phone} onChange={v => setForm(f => ({ ...f, phone: v }))} placeholder="+91 98765 43210" />
              <Field label="City" value={form.city} onChange={v => setForm(f => ({ ...f, city: v }))} />
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1.5">Tier</label>
                <select value={form.tier} onChange={e => setForm(f => ({ ...f, tier: e.target.value }))} className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm">
                  {TIERS.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <Field label="Credit Limit (₹)" type="number" value={form.credit_limit} onChange={v => setForm(f => ({ ...f, credit_limit: v }))} placeholder="0" />
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1.5">Payment Terms</label>
                <select value={form.payment_terms} onChange={e => setForm(f => ({ ...f, payment_terms: e.target.value }))} className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm">
                  {PAYMENT_TERMS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-700 block mb-1.5">Notes</label>
              <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} placeholder="Internal notes about this client..." className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm resize-none" />
            </div>
            {formError && <p className="text-sm text-red-600">{formError}</p>}
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => { setShowAddModal(false); setEditClient(null) }} className="px-4 py-2 text-sm text-gray-600">Cancel</button>
              <button type="submit" disabled={saving} className="px-5 py-2 bg-gold-500 text-navy-900 rounded-xl text-sm font-semibold hover:bg-gold-400 disabled:opacity-50">{saving ? 'Saving...' : editClient ? 'Save Changes' : 'Add Client'}</button>
            </div>
          </form>
        </Modal>
      )}

      {/* Detail Modal */}
      {detailClient && (
        <Modal onClose={() => setDetailClient(null)} title={detailClient.business_name}>
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-navy-800 to-navy-900 flex items-center justify-center overflow-hidden">
                <img src={`https://api.dicebear.com/7.x/initials/svg?seed=${detailClient.business_name}`} alt="" className="w-full h-full" />
              </div>
              <div>
                <p className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase inline-block mb-1 ${detailClient.tier === 'Platinum' ? 'bg-purple-50 text-purple-700' : detailClient.tier === 'Gold' ? 'bg-gold-50 text-gold-700' : 'bg-gray-50 text-gray-600'}`}>{detailClient.tier}</p>
                <p className={`text-xs ${detailClient.status === 'active' ? 'text-emerald-600' : 'text-gray-400'}`}>{detailClient.status === 'active' ? 'Active' : 'Inactive'}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><p className="text-xs text-gray-500">Email</p><p className="text-sm font-medium text-navy-900">{detailClient.email}</p></div>
              <div><p className="text-xs text-gray-500">Phone</p><p className="text-sm font-medium text-navy-900">{detailClient.phone || '—'}</p></div>
              <div><p className="text-xs text-gray-500">City</p><p className="text-sm font-medium text-navy-900">{detailClient.city || '—'}</p></div>
              <div><p className="text-xs text-gray-500">Credit Limit</p><p className="text-sm font-medium text-navy-900">₹{(detailClient.credit_limit || 0).toLocaleString('en-IN')}</p></div>
              <div><p className="text-xs text-gray-500">Payment Terms</p><p className="text-sm font-medium text-navy-900">{PAYMENT_TERMS.find(p => p.value === detailClient.payment_terms)?.label || 'COD'}</p></div>
              <div><p className="text-xs text-gray-500">Total Revenue</p><p className="text-sm font-medium text-navy-900">₹{getClientRevenue(detailClient).toLocaleString('en-IN')}</p></div>
            </div>
            {detailClient.notes && (
              <div className="bg-cream-100 rounded-xl p-3">
                <p className="text-xs text-gray-500 mb-1">Notes</p>
                <p className="text-sm text-navy-900">{detailClient.notes}</p>
              </div>
            )}
            <div>
              <h4 className="text-xs font-semibold text-gray-500 uppercase mb-3">Order History ({getClientOrders(detailClient).length})</h4>
              {getClientOrders(detailClient).length === 0 ? (
                <p className="text-sm text-gray-400">No orders yet from this client.</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {getClientOrders(detailClient).slice(0, 10).map(o => {
                    const total = o.order_items?.reduce((s, i) => s + (i.unit_price_at_order || 0) * (i.quantity || 0), 0) || 0
                    return (
                      <div key={o.id} className="flex items-center justify-between bg-white border border-gray-100 rounded-lg p-3">
                        <div>
                          <p className="text-xs font-mono text-navy-800">#{o.id?.slice(0, 8).toUpperCase()}</p>
                          <p className="text-[10px] text-gray-400">{new Date(o.created_at).toLocaleDateString('en-IN')}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-semibold text-navy-900">₹{total.toLocaleString('en-IN')}</p>
                          <p className="text-[10px] text-gray-500 capitalize">{o.status?.replace('_', ' ')}</p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => { openEdit(detailClient); setDetailClient(null) }} className="px-4 py-2 text-sm text-gold-600 font-medium">Edit Client</button>
              <button type="button" onClick={() => setDetailClient(null)} className="px-4 py-2 text-sm text-gray-600">Close</button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Confirm */}
      {deleteConfirm && (
        <Modal onClose={() => setDeleteConfirm(null)} title="Delete Client">
          <p className="text-sm text-gray-600 mb-4">Are you sure you want to delete <strong>"{deleteConfirm.business_name}"</strong>? This cannot be undone.</p>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setDeleteConfirm(null)} className="px-4 py-2 text-sm text-gray-600">Cancel</button>
            <button type="button" onClick={handleDelete} className="px-4 py-2 bg-red-600 text-white rounded-xl text-sm font-semibold hover:bg-red-700">Delete</button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function Field({ label, value, onChange, type = 'text', placeholder, required }) {
  return (
    <div>
      <label className="text-xs font-medium text-gray-700 block mb-1.5">{label}</label>
      <input type={type} value={value} onChange={e => onChange(e.target.value)} required={required} placeholder={placeholder} className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-gold-400" />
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
          <button type="button" onClick={onClose} className="p-1 text-gray-400 hover:text-navy-900">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
