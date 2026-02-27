import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useToast } from '../context/ToastContext'
import Pagination from '../components/Pagination'

const STATUS_OPTIONS = ['new', 'accepted', 'rejected', 'in_production', 'shipped', 'delivered', 'cancelled']
const PAYMENT_OPTIONS = ['pending', 'paid', 'failed', 'refunded']
const REFUND_OPTIONS = ['none', 'requested', 'processing', 'completed', 'rejected']
const PAGE_SIZE = 25

export default function OrdersPage() {
  const [searchParams] = useSearchParams()
  const { showToast } = useToast()
  const [orders, setOrders] = useState([])
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [profiles, setProfiles] = useState({})
  const [loading, setLoading] = useState(true)
  const [filterStatus, setFilterStatus] = useState(searchParams.get('status') || '')
  const [filterPayment, setFilterPayment] = useState(searchParams.get('payment') || '')
  const [filterRefund, setFilterRefund] = useState('')
  const [datePreset, setDatePreset] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [search, setSearch] = useState(searchParams.get('search') || '')
  const [detailOrder, setDetailOrder] = useState(null)
  const [updating, setUpdating] = useState(false)
  const [quickStatus, setQuickStatus] = useState(null)
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [refundModal, setRefundModal] = useState(null)

  useEffect(() => {
    loadOrders()
  }, [filterStatus, filterPayment, filterRefund, fromDate, toDate, page])

  // Realtime: refetch when orders change (any portal)
  useEffect(() => {
    const channel = supabase.channel('admin-orders-live').on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => loadOrders()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [filterStatus, filterPayment, filterRefund, fromDate, toDate, page])

  function applyDatePreset(preset) {
    setDatePreset(preset)
    const now = new Date()
    if (preset === 'today') {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
      setFromDate(d.toISOString().slice(0, 10))
      setToDate(now.toISOString().slice(0, 10))
    } else if (preset === '7') {
      const start = new Date(now)
      start.setDate(start.getDate() - 7)
      setFromDate(start.toISOString().slice(0, 10))
      setToDate(now.toISOString().slice(0, 10))
    } else if (preset === '30') {
      const start = new Date(now)
      start.setDate(start.getDate() - 30)
      setFromDate(start.toISOString().slice(0, 10))
      setToDate(now.toISOString().slice(0, 10))
    } else if (preset === 'month') {
      setFromDate(new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10))
      setToDate(now.toISOString().slice(0, 10))
    } else {
      setFromDate('')
      setToDate('')
    }
  }

  async function loadOrders() {
    setLoading(true)
    const from = (page - 1) * PAGE_SIZE
    const to = from + PAGE_SIZE - 1
    let q = supabase.from('orders').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range(from, to)
    if (filterStatus) q = q.eq('status', filterStatus)
    if (filterPayment) q = q.eq('payment_status', filterPayment)
    if (filterRefund) q = q.eq('refund_status', filterRefund)
    if (fromDate) q = q.gte('created_at', fromDate + 'T00:00:00')
    if (toDate) q = q.lte('created_at', toDate + 'T23:59:59')
    const { data: ordersData, count } = await q
    const list = ordersData || []
    setTotalCount(count || 0)
    const userIds = [...new Set(list.map((o) => o.user_id))]
    if (userIds.length > 0) {
      const { data: profs } = await supabase.from('profiles').select('id, email, name, company').in('id', userIds)
      setProfiles(Object.fromEntries((profs || []).map((p) => [p.id, { email: p.email, name: p.name, company: p.company }])))
    } else {
      setProfiles({})
    }
    setOrders(list)
    setLoading(false)
  }

  async function loadOrderDetail(orderId) {
    const { data: order } = await supabase.from('orders').select('*').eq('id', orderId).single()
    if (!order) return
    const isRetail = !!order.retailer_id
    const items = isRetail
      ? (await supabase.from('retail_order_items').select('*, retail_product:retail_products(id, name, image_url)').eq('order_id', orderId)).data || []
      : (await supabase.from('order_items').select('*, product:products(id, name, image_url)').eq('order_id', orderId)).data || []
    const buyer = await supabase.from('profiles').select('*').eq('id', order.user_id).single()
    const retailer = order.retailer_id ? (await supabase.from('profiles').select('id, company, name, email').eq('id', order.retailer_id).single()).data : null
    setDetailOrder({ ...order, items, buyer: buyer.data, retailer })
  }

  async function updateOrderStatus(orderId, status) {
    setUpdating(true)
    const { error } = await supabase.from('orders').update({ status, updated_at: new Date().toISOString() }).eq('id', orderId)
    if (error) showToast(error.message, 'error')
    else {
      showToast('Order status updated', 'success')
      const { logActivity } = await import('../lib/activityLog')
      logActivity('Order status updated', 'order', orderId, { status }).catch(() => {})
    }
    setQuickStatus(null)
    setDetailOrder((d) => (d?.id === orderId ? { ...d, status } : d))
    setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)))
    setUpdating(false)
  }

  async function processRefund(orderId, refundStatus, refundAmount, refundReason) {
    setUpdating(true)
    const payload = {
      refund_status: refundStatus,
      refund_amount: refundAmount || null,
      refund_reason: refundReason || null,
      updated_at: new Date().toISOString(),
    }
    if (refundStatus === 'completed') {
      payload.refunded_at = new Date().toISOString()
      payload.payment_status = 'refunded'
    }
    const { error } = await supabase.from('orders').update(payload).eq('id', orderId)
    if (error) {
      showToast(error.message, 'error')
    } else {
      showToast(`Refund ${refundStatus}`, 'success')
      const { logActivity } = await import('../lib/activityLog')
      logActivity(`Refund ${refundStatus}`, 'order', orderId, payload).catch(() => {})
      loadOrders()
    }
    setRefundModal(null)
    setUpdating(false)
  }

  async function bulkMarkShipped() {
    if (selectedIds.size === 0) return
    setUpdating(true)
    for (const id of selectedIds) {
      await supabase.from('orders').update({ status: 'shipped', updated_at: new Date().toISOString() }).eq('id', id)
      const { logActivity } = await import('../lib/activityLog')
      logActivity('Order status updated', 'order', id, { status: 'shipped' }).catch(() => {})
    }
    showToast(`${selectedIds.size} order(s) marked shipped`, 'success')
    setOrders((prev) => prev.map((o) => (selectedIds.has(o.id) ? { ...o, status: 'shipped' } : o)))
    setSelectedIds(new Set())
    setUpdating(false)
  }

  function exportSelectedCSV() {
    if (selectedIds.size === 0) return
    const list = filteredOrders().filter((o) => selectedIds.has(o.id))
    const headers = ['Order ID', 'Date', 'Buyer', 'Role', 'Total', 'Status', 'Payment']
    const rows = list.map((o) => {
      const p = profiles[o.user_id]
      const buyer = p?.company || p?.name || p?.email || o.user_id
      return [o.id.slice(0, 8), o.created_at, buyer, o.role_at_order, o.total_amount ?? '', o.status, o.payment_status ?? '']
    })
    const csv = [headers.join(','), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `orders-selected-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  function exportCSV() {
    const headers = ['Order ID', 'Date', 'Buyer', 'Role', 'Total', 'Status', 'Payment']
    const rows = filteredOrders().map((o) => {
      const p = profiles[o.user_id]
      const buyer = p?.company || p?.name || p?.email || o.user_id
      return [o.id.slice(0, 8), o.created_at, buyer, o.role_at_order, o.total_amount ?? '', o.status, o.payment_status ?? '']
    })
    const csv = [headers.join(','), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `orders-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  function filteredOrders() {
    let list = orders
    if (search.trim()) {
      const s = search.toLowerCase()
      list = list.filter((o) => {
        const p = profiles[o.user_id]
        const buyer = `${p?.email || ''} ${p?.name || ''} ${p?.company || ''} ${o.id}`
        return buyer.toLowerCase().includes(s)
      })
    }
    return list
  }

  const list = filteredOrders()

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-semibold text-slate-800">Orders</h2>
        <button onClick={exportCSV} className="px-3 py-1.5 bg-slate-200 text-slate-700 rounded text-sm hover:bg-slate-300">
          Export CSV
        </button>
      </div>

      <div className="flex flex-wrap gap-3 items-center">
        <input type="text" placeholder="Search buyer or order ID..." value={search} onChange={(e) => setSearch(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm w-56" />
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm">
          <option value="">All statuses</option>
          {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={filterPayment} onChange={(e) => setFilterPayment(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm">
          <option value="">All payment statuses</option>
          {PAYMENT_OPTIONS.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select value={filterRefund} onChange={(e) => setFilterRefund(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm">
          <option value="">All refund statuses</option>
          {REFUND_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <select value={datePreset} onChange={(e) => applyDatePreset(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm">
          <option value="">All time</option>
          <option value="today">Today</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option value="month">This month</option>
        </select>
        {(fromDate || toDate) && (
          <>
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="px-2 py-1.5 border rounded text-sm" />
            <span className="text-slate-500">to</span>
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="px-2 py-1.5 border rounded text-sm" />
          </>
        )}
        {selectedIds.size > 0 && (
          <>
            <span className="text-sm text-slate-600">{selectedIds.size} selected</span>
            <button type="button" onClick={bulkMarkShipped} disabled={updating} className="px-2 py-1.5 bg-indigo-600 text-white rounded text-sm hover:bg-indigo-700 disabled:opacity-50">Mark shipped</button>
            <button type="button" onClick={exportSelectedCSV} className="px-2 py-1.5 bg-slate-200 text-slate-700 rounded text-sm hover:bg-slate-300">Export selected</button>
            <button type="button" onClick={() => setSelectedIds(new Set())} className="px-2 py-1.5 text-slate-600 text-sm">Clear</button>
          </>
        )}
      </div>

      {loading ? (
        <div className="bg-white rounded-lg shadow border border-slate-200 p-8">
          <div className="h-6 w-32 bg-slate-200 animate-pulse rounded mb-4" />
          <div className="space-y-2">
            {[1, 2, 3, 4, 5, 6, 7].map((i) => (
              <div key={i} className="h-12 bg-slate-100 animate-pulse rounded" />
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-2 py-2 w-8">
                    <input type="checkbox" checked={list.length > 0 && selectedIds.size === list.length} onChange={(e) => setSelectedIds(e.target.checked ? new Set(list.map((o) => o.id)) : new Set())} className="rounded" />
                  </th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Order</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Channel</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Buyer</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Total</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Status</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Payment</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Refund</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Date</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.map((o) => {
                  const p = profiles[o.user_id]
                  const buyer = p?.company || p?.name || p?.email || o.user_id
                  return (
                    <tr key={o.id} className="border-t border-slate-100 hover:bg-slate-50">
                      <td className="px-2 py-2">
                        <input type="checkbox" checked={selectedIds.has(o.id)} onChange={(e) => setSelectedIds((prev) => { const n = new Set(prev); if (e.target.checked) n.add(o.id); else n.delete(o.id); return n })} className="rounded" />
                      </td>
                      <td className="px-4 py-2 font-mono text-xs text-slate-800">{o.id.slice(0, 8)}…</td>
                      <td className="px-4 py-2">
                        <span className={`px-2 py-0.5 rounded text-xs font-medium ${o.retailer_id ? 'bg-violet-100 text-violet-800' : 'bg-slate-100 text-slate-700'}`}>
                          {o.retailer_id ? 'B2C' : 'B2B'}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-slate-800">{String(buyer).slice(0, 28)}</td>
                      <td className="px-4 py-2 text-slate-700">₹{Number(o.total_amount || 0).toLocaleString('en-IN')}</td>
                      <td className="px-4 py-2"><StatusBadge status={o.status} /></td>
                      <td className="px-4 py-2"><PaymentBadge status={o.payment_status} /></td>
                      <td className="px-4 py-2"><RefundBadge status={o.refund_status} /></td>
                      <td className="px-4 py-2 text-slate-500">{o.created_at ? new Date(o.created_at).toLocaleString() : ''}</td>
                      <td className="px-4 py-2 space-x-1">
                        <button type="button" onClick={() => loadOrderDetail(o.id)} className="text-indigo-600 hover:underline">Detail</button>
                        {o.payment_status === 'paid' && (!o.refund_status || o.refund_status === 'none' || o.refund_status === 'requested') && (
                          <button type="button" onClick={() => setRefundModal(o)} className="text-xs text-amber-600 hover:underline">Refund</button>
                        )}
                        {quickStatus === o.id ? (
                          <span className="text-xs text-slate-500">...</span>
                        ) : (
                          ['shipped', 'delivered'].map((s) => (
                            <button key={s} type="button" onClick={() => { setQuickStatus(o.id); updateOrderStatus(o.id, s) }} disabled={updating} className="text-xs text-indigo-600 hover:underline">
                              {s}
                            </button>
                          ))
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {list.length === 0 && <p className="p-4 text-slate-500">No orders match.</p>}
          <Pagination page={page} totalPages={Math.ceil(totalCount / PAGE_SIZE)} onPageChange={setPage} />
        </div>
      )}

      {detailOrder && (
        <OrderDetailModal
          order={detailOrder}
          onClose={() => setDetailOrder(null)}
          onStatusChange={(status) => { updateOrderStatus(detailOrder.id, status); setDetailOrder((d) => d ? { ...d, status } : d) }}
          onRefund={() => setRefundModal(detailOrder)}
          updating={updating}
        />
      )}

      {refundModal && (
        <RefundModal
          order={refundModal}
          onClose={() => setRefundModal(null)}
          onProcess={processRefund}
          updating={updating}
        />
      )}
    </div>
  )
}

function StatusBadge({ status }) {
  const styles = { new: 'bg-indigo-100 text-indigo-800', accepted: 'bg-blue-100 text-blue-800', rejected: 'bg-red-100 text-red-800', in_production: 'bg-amber-100 text-amber-800', shipped: 'bg-emerald-100 text-emerald-800', delivered: 'bg-emerald-200 text-emerald-900', cancelled: 'bg-red-100 text-red-800' }
  const labels = { new: 'New', accepted: 'Accepted', rejected: 'Rejected', in_production: 'In production', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled' }
  return <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${styles[status] || 'bg-slate-100 text-slate-700'}`}>{labels[status] || status || '—'}</span>
}
function PaymentBadge({ status }) {
  const styles = { pending: 'bg-amber-100 text-amber-800', paid: 'bg-emerald-100 text-emerald-800', failed: 'bg-red-100 text-red-800', refunded: 'bg-slate-200 text-slate-700' }
  return <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${styles[status] || 'bg-slate-100 text-slate-700'}`}>{status || '—'}</span>
}

function RefundBadge({ status }) {
  if (!status || status === 'none') return <span className="text-slate-400 text-xs">—</span>
  const styles = { requested: 'bg-amber-100 text-amber-800', processing: 'bg-blue-100 text-blue-800', completed: 'bg-emerald-100 text-emerald-800', rejected: 'bg-red-100 text-red-800' }
  return <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${styles[status] || 'bg-slate-100 text-slate-700'}`}>{status}</span>
}

function OrderDetailModal({ order, onClose, onStatusChange, onRefund, updating }) {
  const [status, setStatus] = useState(order.status)
  const [saving, setSaving] = useState(false)
  const buyer = order.buyer
  const displayName = buyer?.company || buyer?.name || buyer?.email || order.user_id
  const isB2C = !!order.retailer_id
  const retailerName = order.retailer ? (order.retailer.company || order.retailer.name || order.retailer.email) : null

  async function saveStatus() {
    setSaving(true)
    await supabase.from('orders').update({ status, updated_at: new Date().toISOString() }).eq('id', order.id)
    onStatusChange(status)
    setSaving(false)
  }

  function itemName(i) {
    return i.product_name_snapshot || i.product_name || i.retail_product?.name || i.product?.name || 'Item'
  }
  function itemPrice(i) {
    return i.unit_price_at_order ?? i.unit_price ?? 0
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="p-4 border-b flex justify-between items-center">
          <h3 className="font-semibold text-slate-800">Order {order.id.slice(0, 8)}…</h3>
          <button type="button" onClick={onClose} className="text-slate-500 hover:text-slate-700">✕</button>
        </div>
        <div className="p-4 space-y-4 text-sm">
          <p><strong>Channel:</strong> <span className={isB2C ? 'text-violet-600' : 'text-slate-600'}>{isB2C ? 'B2C (Retail)' : 'B2B (Wholesale)'}</span></p>
          {isB2C && retailerName && <p><strong>Store / Retailer:</strong> {retailerName}</p>}
          <p><strong>Buyer:</strong> {displayName} ({buyer?.email})</p>
          <p><strong>Role at order:</strong> {order.role_at_order}</p>
          <p><strong>Total:</strong> ₹{Number(order.total_amount || 0).toLocaleString('en-IN')}</p>
          <p><strong>Status:</strong> {order.status} · <strong>Payment:</strong> {order.payment_status || '—'}</p>
          {order.refund_status && order.refund_status !== 'none' && (
            <p><strong>Refund:</strong> <RefundBadge status={order.refund_status} /> {order.refund_amount ? `₹${Number(order.refund_amount).toLocaleString('en-IN')}` : ''}</p>
          )}
          {order.refund_reason && <p><strong>Refund reason:</strong> {order.refund_reason}</p>}
          {order.rejection_reason && <p><strong>Rejection reason:</strong> <span className="text-red-700">{order.rejection_reason}</span></p>}
          {order.tracking_number && <p><strong>Tracking:</strong> {order.tracking_number}{order.carrier ? ` (${order.carrier})` : ''}</p>}
          {order.shipped_at && <p><strong>Shipped at:</strong> {new Date(order.shipped_at).toLocaleString()}</p>}
          {order.delivered_at && <p><strong>Delivered at:</strong> {new Date(order.delivered_at).toLocaleString()}</p>}
          {order.shipping_address && <p><strong>Shipping:</strong> {typeof order.shipping_address === 'object' ? [order.shipping_address.address, order.shipping_address.city, order.shipping_address.state, order.shipping_address.pincode].filter(Boolean).join(', ') : String(order.shipping_address)}</p>}
          <div>
            <strong>Items:</strong>
            <ul className="mt-1 space-y-1">
              {(order.items || []).map((i) => (
                <li key={i.id}>{itemName(i)} × {i.quantity} — ₹{Number(itemPrice(i)).toLocaleString('en-IN')}</li>
              ))}
            </ul>
          </div>
          <div className="flex gap-2 items-center flex-wrap">
            <label className="font-medium">Change status:</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-2 py-1 border rounded">
              {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <button type="button" onClick={saveStatus} disabled={saving} className="px-3 py-1 bg-indigo-600 text-white rounded text-sm hover:bg-indigo-700 disabled:opacity-50">
              {saving ? 'Saving...' : 'Save'}
            </button>
            {order.payment_status === 'paid' && (!order.refund_status || order.refund_status === 'none' || order.refund_status === 'requested') && (
              <button type="button" onClick={onRefund} className="px-3 py-1 bg-amber-600 text-white rounded text-sm hover:bg-amber-700">Refund</button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function RefundModal({ order, onClose, onProcess, updating }) {
  const [refundStatus, setRefundStatus] = useState(order.refund_status === 'requested' ? 'processing' : 'processing')
  const [refundAmount, setRefundAmount] = useState(order.refund_amount || order.total_amount || 0)
  const [refundReason, setRefundReason] = useState(order.refund_reason || '')

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-semibold text-slate-800 mb-4">Process refund</h3>
        <p className="text-sm text-slate-600 mb-3">Order {order.id.slice(0, 8)}… — ₹{Number(order.total_amount || 0).toLocaleString('en-IN')}</p>
        <div className="space-y-3">
          <div>
            <label className="block text-sm text-slate-600 mb-1">Refund status</label>
            <select value={refundStatus} onChange={(e) => setRefundStatus(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              <option value="processing">Processing</option>
              <option value="completed">Completed</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          <div>
            <label className="block text-sm text-slate-600 mb-1">Refund amount (₹)</label>
            <input type="number" step="0.01" min="0" max={order.total_amount || 0} value={refundAmount} onChange={(e) => setRefundAmount(parseFloat(e.target.value) || 0)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
          </div>
          <div>
            <label className="block text-sm text-slate-600 mb-1">Reason / notes</label>
            <textarea value={refundReason} onChange={(e) => setRefundReason(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" rows={2} placeholder="Customer requested, defective item, etc." />
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-slate-700 hover:bg-slate-100 rounded-lg text-sm">Cancel</button>
          <button type="button" onClick={() => onProcess(order.id, refundStatus, refundAmount, refundReason)} disabled={updating} className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50 text-sm">{updating ? 'Processing...' : 'Submit'}</button>
        </div>
      </div>
    </div>
  )
}
