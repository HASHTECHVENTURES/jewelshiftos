import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'

const STATUS_COLORS = {
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  processing: 'bg-blue-50 text-blue-700 border-blue-200',
  overdue: 'bg-red-50 text-red-700 border-red-200',
  partial: 'bg-purple-50 text-purple-700 border-purple-200',
}
const PAYMENT_METHODS = [
  { value: 'bank_transfer', label: 'Bank Transfer / NEFT / RTGS' },
  { value: 'upi', label: 'UPI' },
  { value: 'cash', label: 'Cash' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'other', label: 'Other' },
]
const PAGE_SIZE = 15

export default function Settlements() {
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')
  const [selected, setSelected] = useState(null)
  const [payments, setPayments] = useState([])
  const [page, setPage] = useState(1)
  const [userId, setUserId] = useState(null)
  const [toast, setToast] = useState(null)

  const [showPayment, setShowPayment] = useState(false)
  const [paymentForm, setPaymentForm] = useState({ amount: '', method: 'bank_transfer', reference: '', notes: '' })
  const [paymentSaving, setPaymentSaving] = useState(false)
  const [paymentError, setPaymentError] = useState('')

  function showToast(msg) { setToast(msg); setTimeout(() => setToast(null), 3000) }

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    setUserId(user?.id)
    const { data } = await supabase.from('settlements').select('*').eq('wholesaler_id', user.id).order('created_at', { ascending: false })
    const processed = (data ?? []).map(s => {
      const paid = Number(s.amount_paid) || 0
      const total = Number(s.amount) || 0
      const isOverdue = s.due_date && new Date(s.due_date) < new Date() && s.status !== 'completed'
      let status = s.status
      if (paid > 0 && paid < total) status = 'partial'
      else if (isOverdue && status !== 'completed') status = 'overdue'
      return { ...s, amount_paid: paid, computed_status: status }
    })
    setList(processed)
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    const channel = supabase.channel('wholesaler-settlements-live').on('postgres_changes', { event: '*', schema: 'public', table: 'settlements' }, () => load()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [load])

  async function loadPayments(settlementId) {
    const { data } = await supabase.from('settlement_payments').select('*').eq('settlement_id', settlementId).order('paid_at', { ascending: false })
    setPayments(data ?? [])
  }

  useEffect(() => {
    if (selected) loadPayments(selected.id)
    else setPayments([])
  }, [selected?.id])

  function getDaysOverdue(s) {
    if (!s.due_date || s.computed_status === 'completed') return 0
    const diff = Math.floor((new Date() - new Date(s.due_date)) / (1000 * 60 * 60 * 24))
    return diff > 0 ? diff : 0
  }

  const totalReceived = list.filter(s => s.computed_status === 'completed').reduce((sum, s) => sum + Number(s.amount), 0)
  const totalPartial = list.reduce((sum, s) => sum + (s.amount_paid || 0), 0) - totalReceived
  const totalPending = list.filter(s => ['pending', 'processing', 'partial'].includes(s.computed_status)).reduce((sum, s) => sum + (Number(s.amount) - (s.amount_paid || 0)), 0)
  const totalOverdue = list.filter(s => s.computed_status === 'overdue').reduce((sum, s) => sum + (Number(s.amount) - (s.amount_paid || 0)), 0)

  const filtered = filter === 'all' ? list : list.filter(s => s.computed_status === filter || (filter === 'pending' && s.computed_status === 'processing'))
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  async function recordPayment(e) {
    e.preventDefault()
    setPaymentError('')
    const amt = Number(paymentForm.amount)
    if (!amt || amt <= 0) { setPaymentError('Enter a valid amount'); return }
    const remaining = Number(selected.amount) - (selected.amount_paid || 0)
    if (amt > remaining) { setPaymentError(`Amount exceeds remaining balance (₹${remaining.toLocaleString('en-IN')})`); return }
    setPaymentSaving(true)
    await supabase.from('settlement_payments').insert({
      settlement_id: selected.id,
      amount: amt,
      method: paymentForm.method,
      reference: paymentForm.reference.trim() || null,
      notes: paymentForm.notes.trim() || null,
      created_by: userId,
    })
    const newPaid = (selected.amount_paid || 0) + amt
    const newStatus = newPaid >= Number(selected.amount) ? 'completed' : 'partial'
    await supabase.from('settlements').update({ amount_paid: newPaid, status: newStatus, paid_at: newStatus === 'completed' ? new Date().toISOString() : null }).eq('id', selected.id)
    setPaymentSaving(false)
    showToast('Payment recorded')
    setShowPayment(false)
    setPaymentForm({ amount: '', method: 'bank_transfer', reference: '', notes: '' })
    await load()
    const updated = list.find(s => s.id === selected.id)
    if (updated) setSelected({ ...updated, amount_paid: newPaid, computed_status: newStatus })
    loadPayments(selected.id)
  }

  function exportCSV() {
    if (list.length === 0) return
    const headers = ['Settlement ID', 'Client', 'Amount', 'Paid', 'Balance', 'Method', 'Due Date', 'Status', 'Days Overdue']
    const rows = list.map(s => [
      `STL-${s.id.slice(0, 8).toUpperCase()}`,
      s.client_name || '',
      s.amount,
      s.amount_paid || 0,
      Number(s.amount) - (s.amount_paid || 0),
      s.method || '',
      s.due_date || '',
      s.computed_status,
      getDaysOverdue(s),
    ])
    const csv = [headers, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `settlements-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    showToast('Settlements exported')
  }

  return (
    <div className="space-y-6">
      {toast && <div className="fixed top-4 right-4 z-50 bg-navy-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium">{toast}</div>}

      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-navy-900">Settlements</h1>
          <p className="text-sm text-gray-500 mt-0.5">Track payments, balances, and aging</p>
        </div>
        <button onClick={exportCSV} className="px-4 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-medium hover:bg-gray-50 flex items-center gap-2">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
          Export
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Received', value: totalReceived, color: 'text-emerald-600' },
          { label: 'Partial Payments', value: totalPartial > 0 ? totalPartial : 0, color: 'text-purple-600' },
          { label: 'Pending', value: totalPending, color: 'text-amber-600' },
          { label: 'Overdue', value: totalOverdue, color: 'text-red-600' },
        ].map((s, i) => (
          <div key={i} className="bg-white rounded-2xl border border-gray-100 p-5">
            <p className="text-xs text-gray-400 uppercase tracking-wider font-medium mb-2">{s.label}</p>
            <p className={`text-2xl font-bold ${s.color}`}>₹{s.value >= 100000 ? `${(s.value / 100000).toFixed(1)}L` : s.value.toLocaleString('en-IN')}</p>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex gap-1 bg-gray-100 rounded-xl p-1 w-fit">
          {['all', 'pending', 'partial', 'completed', 'overdue'].map(f => (
            <button key={f} onClick={() => { setFilter(f); setPage(1) }} className={`px-4 py-2 rounded-lg text-sm font-medium capitalize transition-all ${filter === f ? 'bg-white text-navy-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>{f}</button>
          ))}
        </div>
        <p className="text-xs text-gray-400">{filtered.length} settlements</p>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><div className="w-10 h-10 border-4 border-gold-500 border-t-transparent rounded-full animate-spin" /></div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[700px]">
              <thead>
                <tr className="bg-navy-900 text-white">
                  {['Settlement', 'Client', 'Amount', 'Paid', 'Balance', 'Due', 'Aging', 'Status'].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-xs font-medium uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginated.length === 0 ? (
                  <tr><td colSpan={8} className="px-5 py-8 text-center text-gray-500">No settlements. They are created when you accept orders.</td></tr>
                ) : (
                  paginated.map(s => {
                    const balance = Number(s.amount) - (s.amount_paid || 0)
                    const overdueDays = getDaysOverdue(s)
                    return (
                      <tr key={s.id} onClick={() => setSelected(selected?.id === s.id ? null : s)} className={`border-t border-gray-50 cursor-pointer transition-colors ${selected?.id === s.id ? 'bg-gold-50/50' : 'hover:bg-gray-50/50'}`}>
                        <td className="px-4 py-3 font-mono text-xs text-navy-800 font-medium">STL-{s.id.slice(0, 8).toUpperCase()}</td>
                        <td className="px-4 py-3 font-medium text-navy-900 text-xs max-w-[120px] truncate">{s.client_name || '—'}</td>
                        <td className="px-4 py-3 font-semibold text-navy-900 text-xs">₹{Number(s.amount).toLocaleString('en-IN')}</td>
                        <td className="px-4 py-3 text-xs text-emerald-600 font-medium">₹{(s.amount_paid || 0).toLocaleString('en-IN')}</td>
                        <td className={`px-4 py-3 text-xs font-medium ${balance > 0 ? 'text-amber-600' : 'text-gray-400'}`}>₹{balance.toLocaleString('en-IN')}</td>
                        <td className="px-4 py-3 text-gray-600 text-xs">{s.due_date ? new Date(s.due_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—'}</td>
                        <td className={`px-4 py-3 text-xs ${overdueDays > 0 ? 'text-red-600 font-semibold' : 'text-gray-400'}`}>{overdueDays > 0 ? `${overdueDays}d overdue` : '—'}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${STATUS_COLORS[s.computed_status] || 'bg-gray-50 text-gray-600 border-gray-200'}`}>{s.computed_status}</span>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="px-4 py-2 border-t border-gray-100 flex items-center justify-between">
              <span className="text-xs text-gray-500">Page {page} of {totalPages}</span>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} className="p-1.5 rounded bg-gray-100 text-gray-600 hover:bg-gray-200 disabled:opacity-40">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                </button>
                <button type="button" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages} className="p-1.5 rounded bg-gray-100 text-gray-600 hover:bg-gray-200 disabled:opacity-40">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Selected settlement detail */}
      {selected && (
        <div className="bg-white rounded-2xl border border-gold-200 p-6 shadow-lg shadow-gold-100/50">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-lg font-semibold text-navy-900">STL-{selected.id.slice(0, 8).toUpperCase()}</h3>
              <p className="text-sm text-gray-500">{selected.client_name || 'Client'}</p>
            </div>
            <button type="button" onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm mb-5">
            <Stat label="Total Amount" value={`₹${Number(selected.amount).toLocaleString('en-IN')}`} />
            <Stat label="Amount Paid" value={`₹${(selected.amount_paid || 0).toLocaleString('en-IN')}`} className="text-emerald-600" />
            <Stat label="Balance" value={`₹${(Number(selected.amount) - (selected.amount_paid || 0)).toLocaleString('en-IN')}`} className={Number(selected.amount) - (selected.amount_paid || 0) > 0 ? 'text-amber-600' : ''} />
            <Stat label="Due Date" value={selected.due_date ? new Date(selected.due_date).toLocaleDateString('en-IN') : '—'} />
          </div>

          {/* Payment History */}
          {payments.length > 0 && (
            <div className="mb-5">
              <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Payment History</h4>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {payments.map(p => (
                  <div key={p.id} className="flex items-center justify-between bg-cream-100/50 rounded-xl px-4 py-3">
                    <div>
                      <p className="text-sm font-semibold text-navy-900">₹{Number(p.amount).toLocaleString('en-IN')}</p>
                      <p className="text-[10px] text-gray-500">{PAYMENT_METHODS.find(m => m.value === p.method)?.label || p.method} {p.reference && `• ${p.reference}`}</p>
                    </div>
                    <p className="text-xs text-gray-400">{new Date(p.paid_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {selected.notes && (
            <div className="mb-5 p-3 bg-cream-100/50 rounded-xl">
              <p className="text-xs text-gray-500 mb-1">Notes</p>
              <p className="text-sm text-navy-900">{selected.notes}</p>
            </div>
          )}

          {selected.computed_status !== 'completed' && (
            <button onClick={() => setShowPayment(true)} className="px-5 py-2.5 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 rounded-xl text-sm font-semibold hover:shadow-lg transition-all">
              Record Payment
            </button>
          )}
        </div>
      )}

      {/* Record Payment Modal */}
      {showPayment && selected && (
        <Modal onClose={() => { setShowPayment(false); setPaymentError('') }} title="Record Payment">
          <form onSubmit={recordPayment} className="space-y-4">
            <div className="bg-cream-100 rounded-xl p-3 text-sm">
              <p className="text-gray-600">Balance due: <span className="font-bold text-navy-900">₹{(Number(selected.amount) - (selected.amount_paid || 0)).toLocaleString('en-IN')}</span></p>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-700 block mb-1.5">Amount Received *</label>
              <input type="number" value={paymentForm.amount} onChange={e => setPaymentForm(f => ({ ...f, amount: e.target.value }))} placeholder="Enter amount" required className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-gold-400" />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-700 block mb-1.5">Payment Method *</label>
              <select value={paymentForm.method} onChange={e => setPaymentForm(f => ({ ...f, method: e.target.value }))} className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm">
                {PAYMENT_METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-700 block mb-1.5">Reference / Transaction ID</label>
              <input type="text" value={paymentForm.reference} onChange={e => setPaymentForm(f => ({ ...f, reference: e.target.value }))} placeholder="e.g. UTR number, cheque number" className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-gold-400" />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-700 block mb-1.5">Notes</label>
              <textarea value={paymentForm.notes} onChange={e => setPaymentForm(f => ({ ...f, notes: e.target.value }))} rows={2} placeholder="Optional notes..." className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm resize-none" />
            </div>
            {paymentError && <p className="text-sm text-red-600">{paymentError}</p>}
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => { setShowPayment(false); setPaymentError('') }} className="px-4 py-2 text-sm text-gray-600">Cancel</button>
              <button type="submit" disabled={paymentSaving} className="px-5 py-2 bg-gold-500 text-navy-900 rounded-xl text-sm font-semibold hover:bg-gold-400 disabled:opacity-50">{paymentSaving ? 'Saving...' : 'Record Payment'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}

function Stat({ label, value, className = '' }) {
  return (
    <div className="bg-cream-100/50 rounded-xl px-4 py-3">
      <p className="text-[10px] text-gray-500 uppercase tracking-wider">{label}</p>
      <p className={`font-bold text-navy-900 mt-0.5 ${className}`}>{value}</p>
    </div>
  )
}

function Modal({ onClose, title, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6">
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
