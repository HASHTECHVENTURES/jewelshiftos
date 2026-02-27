import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export default function PaymentsPage() {
  const [ordersByPayment, setOrdersByPayment] = useState({ pending: [], paid: [], failed: [], refunded: [] })
  const [paymentsList, setPaymentsList] = useState([])
  const [profiles, setProfiles] = useState({})
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('pending')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  useEffect(() => {
    load()
  }, [fromDate, toDate])

  useEffect(() => {
    const channel = supabase.channel('admin-payments-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, () => load())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [fromDate, toDate])

  async function load() {
    let q = supabase.from('orders').select('id, user_id, total_amount, payment_status, payment_method, created_at').order('created_at', { ascending: false })
    if (fromDate) q = q.gte('created_at', fromDate + 'T00:00:00')
    if (toDate) q = q.lte('created_at', toDate + 'T23:59:59')
    const { data: orders } = await q
    const byStatus = { pending: [], paid: [], failed: [], refunded: [] }
    ;(orders || []).forEach((o) => {
      const s = o.payment_status || 'pending'
      if (byStatus[s]) byStatus[s].push(o)
    })
    setOrdersByPayment(byStatus)
    const userIds = [...new Set((orders || []).map((o) => o.user_id).filter(Boolean))]
    if (userIds.length > 0) {
      const { data: profs } = await supabase.from('profiles').select('id, email, company, name').in('id', userIds)
      setProfiles(Object.fromEntries((profs || []).map((p) => [p.id, p])))
    } else {
      setProfiles({})
    }
    const { data: payments } = await supabase.from('payments').select('*').order('created_at', { ascending: false }).limit(200)
    setPaymentsList(payments || [])
    setLoading(false)
  }

  const list = ordersByPayment[activeTab] || []
  const statusLabels = { pending: 'Pending', paid: 'Paid', failed: 'Failed', refunded: 'Refunded' }

  function exportCSV() {
    const headers = ['Order ID', 'Buyer', 'Amount', 'Method', 'Status', 'Date']
    const rows = list.map((o) => {
      const p = profiles[o.user_id]
      const buyer = p?.company || p?.name || p?.email || o.user_id
      return [o.id?.slice(0, 8), buyer, o.total_amount, o.payment_method || '—', o.payment_status || '—', o.created_at ? new Date(o.created_at).toISOString() : '—']
    })
    const csv = [headers.join(','), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `payments-${activeTab}-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-semibold text-slate-800">Payments</h2>
        <button onClick={exportCSV} className="px-3 py-1.5 bg-slate-200 text-slate-700 rounded text-sm hover:bg-slate-300">Export CSV</button>
      </div>
      <div className="flex flex-wrap gap-3 items-center">
        <span className="text-sm text-slate-600">Date range:</span>
        <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="px-2 py-1.5 border rounded text-sm" />
        <span className="text-slate-500">to</span>
        <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="px-2 py-1.5 border rounded text-sm" />
        {(fromDate || toDate) && <button type="button" onClick={() => { setFromDate(''); setToDate('') }} className="text-sm text-indigo-600 hover:underline">Clear</button>}
      </div>
      <div className="flex gap-2 border-b border-slate-200">
        {['pending', 'paid', 'failed', 'refunded'].map((s) => (
          <button key={s} onClick={() => setActiveTab(s)} className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${activeTab === s ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-600 hover:text-slate-800'}`}>
            {statusLabels[s]} ({(ordersByPayment[s] || []).length})
          </button>
        ))}
      </div>
      {loading ? (
        <div className="bg-white rounded-lg shadow border border-slate-200 p-8">
          <div className="h-6 w-32 bg-slate-200 animate-pulse rounded mb-4" />
          <div className="space-y-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-10 bg-slate-100 animate-pulse rounded" />
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
            <h3 className="px-4 py-3 border-b border-slate-200 font-medium text-slate-800">Orders by payment status</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="text-left px-4 py-2 font-medium text-slate-700">Order</th>
                    <th className="text-left px-4 py-2 font-medium text-slate-700">Buyer</th>
                    <th className="text-left px-4 py-2 font-medium text-slate-700">Amount</th>
                    <th className="text-left px-4 py-2 font-medium text-slate-700">Method</th>
                    <th className="text-left px-4 py-2 font-medium text-slate-700">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((o) => {
                    const p = profiles[o.user_id]
                    const buyer = p?.company || p?.name || p?.email || o.user_id
                    return (
                      <tr key={o.id} className="border-t border-slate-100">
                        <td className="px-4 py-2 font-mono text-xs">{o.id.slice(0, 8)}…</td>
                        <td className="px-4 py-2 text-slate-800">{String(buyer).slice(0, 30)}</td>
                        <td className="px-4 py-2 text-slate-700">₹{Number(o.total_amount || 0).toLocaleString('en-IN')}</td>
                        <td className="px-4 py-2 text-slate-600">{o.payment_method || '—'}</td>
                        <td className="px-4 py-2 text-slate-500">{o.created_at ? new Date(o.created_at).toLocaleString() : '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {list.length === 0 && <p className="p-4 text-slate-500">No orders in this category.</p>}
          </div>
          <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
            <h3 className="px-4 py-3 border-b border-slate-200 font-medium text-slate-800">Payment records</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="text-left px-4 py-2 font-medium text-slate-700">Order ID</th>
                    <th className="text-left px-4 py-2 font-medium text-slate-700">Amount</th>
                    <th className="text-left px-4 py-2 font-medium text-slate-700">Method</th>
                    <th className="text-left px-4 py-2 font-medium text-slate-700">Status</th>
                    <th className="text-left px-4 py-2 font-medium text-slate-700">Paid at</th>
                  </tr>
                </thead>
                <tbody>
                  {paymentsList.map((pay) => (
                    <tr key={pay.id} className="border-t border-slate-100">
                      <td className="px-4 py-2 font-mono text-xs">{pay.order_id?.slice(0, 8) || '—'}…</td>
                      <td className="px-4 py-2 text-slate-800">₹{Number(pay.amount || 0).toLocaleString('en-IN')}</td>
                      <td className="px-4 py-2 text-slate-600">{pay.payment_method || '—'}</td>
                      <td className="px-4 py-2 text-slate-600">{pay.payment_status || '—'}</td>
                      <td className="px-4 py-2 text-slate-500">{pay.created_at ? new Date(pay.created_at).toLocaleString() : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {paymentsList.length === 0 && <p className="p-4 text-slate-500">No payment records yet.</p>}
          </div>
        </>
      )}
    </div>
  )
}
