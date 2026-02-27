import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export default function SettlementsPage() {
  const [list, setList] = useState([])
  const [paymentsBySettlement, setPaymentsBySettlement] = useState({})
  const [profiles, setProfiles] = useState({})
  const [loading, setLoading] = useState(true)
  const [filterStatus, setFilterStatus] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [detailId, setDetailId] = useState(null)

  useEffect(() => {
    load()
  }, [filterStatus, fromDate, toDate])

  useEffect(() => {
    const channel = supabase.channel('admin-settlements-live').on('postgres_changes', { event: '*', schema: 'public', table: 'settlements' }, () => load()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [filterStatus, fromDate, toDate])

  async function load() {
    setLoading(true)
    let q = supabase.from('settlements').select('*').order('created_at', { ascending: false })
    if (filterStatus) q = q.eq('status', filterStatus)
    if (fromDate) q = q.gte('created_at', fromDate + 'T00:00:00')
    if (toDate) q = q.lte('created_at', toDate + 'T23:59:59')
    const { data } = await q
    const ids = [...new Set((data || []).map((s) => s.wholesaler_id))]
    const { data: profs } = await supabase.from('profiles').select('id, company, email').in('id', ids)
    setProfiles(Object.fromEntries((profs || []).map((p) => [p.id, p.company || p.email])))
    setList(data || [])
    const settlementIds = (data || []).map((s) => s.id)
    let bySettlement = {}
    if (settlementIds.length > 0) {
      const { data: payData } = await supabase.from('settlement_payments').select('*').in('settlement_id', settlementIds)
      ;(payData || []).forEach((p) => {
        if (!bySettlement[p.settlement_id]) bySettlement[p.settlement_id] = []
        bySettlement[p.settlement_id].push(p)
      })
    }
    setPaymentsBySettlement(bySettlement)
    setLoading(false)
  }

  function exportCSV() {
    const headers = ['Wholesaler', 'Client', 'Amount', 'Amount paid', 'Status', 'Due date', 'Paid at', 'Created']
    const rows = list.map((s) => [
      profiles[s.wholesaler_id] || s.wholesaler_id,
      s.client_name || '—',
      s.amount,
      s.amount_paid ?? 0,
      s.status,
      s.due_date || '—',
      s.paid_at ? new Date(s.paid_at).toISOString() : '—',
      s.created_at ? new Date(s.created_at).toISOString() : '—',
    ])
    const csv = [headers.join(','), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `settlements-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const detail = detailId ? list.find((s) => s.id === detailId) : null
  const detailPayments = detail ? (paymentsBySettlement[detail.id] || []) : []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-semibold text-slate-800">Settlements</h2>
        <button onClick={exportCSV} className="px-3 py-1.5 bg-slate-200 text-slate-700 rounded text-sm hover:bg-slate-300">Export CSV</button>
      </div>
      <div className="flex flex-wrap gap-3">
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm">
          <option value="">All statuses</option>
          <option value="pending">pending</option>
          <option value="processing">processing</option>
          <option value="completed">completed</option>
          <option value="overdue">overdue</option>
        </select>
        <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="px-2 py-1.5 border border-slate-300 rounded text-sm" />
        <span className="text-slate-500">to</span>
        <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="px-2 py-1.5 border border-slate-300 rounded text-sm" />
        {(fromDate || toDate) && <button type="button" onClick={() => { setFromDate(''); setToDate('') }} className="text-sm text-indigo-600 hover:underline">Clear dates</button>}
      </div>
      {loading ? (
        <div className="bg-white rounded-lg shadow border border-slate-200 p-8">
          <div className="h-6 w-40 bg-slate-200 animate-pulse rounded mb-4" />
          <div className="space-y-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-10 bg-slate-100 animate-pulse rounded" />
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Wholesaler</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Client</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Amount</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Paid</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Status</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Due date</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Created</th>
                <th className="text-left px-4 py-2 font-medium text-slate-700">Actions</th>
              </tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-2 text-slate-800">{profiles[s.wholesaler_id] || s.wholesaler_id}</td>
                  <td className="px-4 py-2 text-slate-700">{s.client_name || '—'}</td>
                  <td className="px-4 py-2 text-slate-700">₹{Number(s.amount).toLocaleString('en-IN')}</td>
                  <td className="px-4 py-2 text-slate-600">₹{Number(s.amount_paid ?? 0).toLocaleString('en-IN')}{(paymentsBySettlement[s.id]?.length > 0) && <span className="text-xs text-slate-500"> ({paymentsBySettlement[s.id].length})</span>}</td>
                  <td className="px-4 py-2"><span className={`px-2 py-0.5 rounded text-xs ${s.status === 'completed' ? 'bg-emerald-100 text-emerald-800' : s.status === 'overdue' ? 'bg-red-100 text-red-800' : 'bg-slate-100 text-slate-700'}`}>{s.status}</span></td>
                  <td className="px-4 py-2 text-slate-500">{s.due_date || '—'}</td>
                  <td className="px-4 py-2 text-slate-500">{s.created_at ? new Date(s.created_at).toLocaleDateString() : '—'}</td>
                  <td className="px-4 py-2"><button type="button" onClick={() => setDetailId(s.id)} className="text-indigo-600 hover:underline text-xs">Detail</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.length === 0 && <p className="p-4 text-slate-500">No settlements.</p>}
        </div>
      )}

      {detail && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setDetailId(null)}>
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-start mb-4">
              <h3 className="font-semibold text-slate-800">Settlement detail</h3>
              <button type="button" onClick={() => setDetailId(null)} className="text-slate-500 hover:text-slate-700">✕</button>
            </div>
            <p className="text-sm text-slate-700"><strong>Wholesaler:</strong> {profiles[detail.wholesaler_id] || detail.wholesaler_id}</p>
            <p className="text-sm text-slate-700"><strong>Client:</strong> {detail.client_name || '—'}</p>
            <p className="text-sm text-slate-700"><strong>Amount:</strong> ₹{Number(detail.amount).toLocaleString('en-IN')} · <strong>Paid:</strong> ₹{Number(detail.amount_paid ?? 0).toLocaleString('en-IN')}</p>
            <p className="text-sm text-slate-700"><strong>Status:</strong> {detail.status} · <strong>Due:</strong> {detail.due_date || '—'}</p>
            {detail.notes && <p className="text-sm text-slate-600 mt-2">{detail.notes}</p>}
            <div className="mt-4">
              <strong className="text-sm">Partial payments</strong>
              {detailPayments.length === 0 ? (
                <p className="text-slate-500 text-sm mt-1">None</p>
              ) : (
                <ul className="mt-1 text-sm space-y-1">
                  {detailPayments.map((p) => (
                    <li key={p.id}>₹{Number(p.amount).toLocaleString('en-IN')} · {p.method} {p.reference ? `· ${p.reference}` : ''} · {p.paid_at ? new Date(p.paid_at).toLocaleString() : ''}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
