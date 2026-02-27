import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'

const STATUS_FILTERS = ['all', 'new', 'accepted', 'rejected', 'in_production', 'shipped', 'delivered']
const STATUS_LABELS = { all: 'All', new: 'New', accepted: 'Accepted', rejected: 'Rejected', in_production: 'In Production', shipped: 'Shipped', delivered: 'Delivered' }
const STATUS_BADGE = {
  new: 'bg-blue-50 text-blue-700 border-blue-200',
  accepted: 'bg-gold-50 text-gold-700 border-gold-200',
  rejected: 'bg-red-50 text-red-600 border-red-200',
  in_production: 'bg-purple-50 text-purple-700 border-purple-200',
  shipped: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  delivered: 'bg-green-50 text-green-800 border-green-200',
}
const PAGE_SIZE = 20
const CARRIERS = ['BlueDart', 'DTDC', 'FedEx', 'Delhivery', 'India Post', 'Professional Courier', 'Other']

export default function Orders() {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [userId, setUserId] = useState(null)

  const loadOrders = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    setUserId(user?.id)
    const { data: ordersData } = await supabase.from('orders').select('*, order_items(*, products(*))').order('created_at', { ascending: false })
    const wo = (ordersData ?? []).filter(o => o.order_items?.some(i => i.products?.wholesaler_id === user.id))
    const { data: profiles } = await supabase.from('profiles').select('id, email, name, company')
    const pm = Object.fromEntries((profiles ?? []).map(p => [p.id, p]))
    const enriched = wo.map(o => ({ ...o, retailer: pm[o.user_id] || { email: 'Unknown' } }))
    setOrders(enriched)
    if (enriched.length > 0) setSelectedOrder(prev => enriched.find(o => o.id === prev?.id) || enriched[0])
    setLoading(false)
  }, [])

  useEffect(() => { loadOrders() }, [loadOrders])

  // Realtime: refresh when orders change
  useEffect(() => {
    const channel = supabase.channel('wholesaler-orders-live').on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => loadOrders()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [loadOrders])

  async function updateStatus(orderId, newStatus, order, extra = {}) {
    const updateData = { status: newStatus, ...extra }
    if (newStatus === 'shipped' && !extra.shipped_at) updateData.shipped_at = new Date().toISOString()
    if (newStatus === 'delivered' && !extra.delivered_at) updateData.delivered_at = new Date().toISOString()
    await supabase.from('orders').update(updateData).eq('id', orderId)
    if (newStatus === 'accepted' && order) {
      const total = order.order_items?.reduce((s, it) => s + (it.unit_price_at_order || 0) * (it.quantity || 0), 0) || 0
      const clientName = order.retailer?.company || order.retailer?.name || order.retailer?.email || 'Retailer'
      const dueDate = new Date()
      dueDate.setDate(dueDate.getDate() + 7)
      await supabase.from('settlements').insert({
        wholesaler_id: userId,
        order_id: orderId,
        client_name: clientName,
        amount: total,
        status: 'pending',
        due_date: dueDate.toISOString().slice(0, 10),
      })
    }
    loadOrders()
  }

  async function saveNotes(orderId, notes) {
    await supabase.from('orders').update({ internal_notes: notes }).eq('id', orderId)
    loadOrders()
  }

  const filtered = orders.filter(o => {
    if (filter !== 'all' && o.status !== filter) return false
    if (search) {
      const q = search.toLowerCase()
      if (!(o.id?.toLowerCase().includes(q) || o.retailer?.email?.toLowerCase().includes(q) || o.retailer?.name?.toLowerCase().includes(q) || o.retailer?.company?.toLowerCase().includes(q))) return false
    }
    if (dateFrom) {
      const d = new Date(o.created_at)
      if (d < new Date(dateFrom)) return false
    }
    if (dateTo) {
      const d = new Date(o.created_at)
      const to = new Date(dateTo)
      to.setHours(23, 59, 59, 999)
      if (d > to) return false
    }
    return true
  })

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const activeOrder = selectedOrder || paginated[0]

  function exportCSV() {
    if (filtered.length === 0) return
    const headers = ['Order ID', 'Date', 'Retailer', 'Items', 'Amount', 'Status', 'ETA', 'Tracking', 'Carrier']
    const rows = filtered.map(o => {
      const total = o.order_items?.reduce((s, i) => s + (i.unit_price_at_order || 0) * (i.quantity || 0), 0) || 0
      const count = o.order_items?.length || 0
      return [
        o.id, new Date(o.created_at).toISOString().slice(0, 10),
        o.retailer?.company || o.retailer?.name || o.retailer?.email || '',
        count, total, o.status, o.eta || '', o.tracking_number || '', o.carrier || ''
      ]
    })
    const csv = [headers, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `orders-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (loading) return <div className="p-8 flex items-center justify-center h-64"><div className="w-10 h-10 border-4 border-gold-500 border-t-transparent rounded-full animate-spin" /></div>

  return (
    <div className="flex flex-col md:flex-row h-[calc(100vh-80px)] overflow-hidden">
      {/* Left panel: order list */}
      <div className="flex-1 flex flex-col min-w-0 bg-navy-900 min-h-0">
        <div className="p-4 md:p-5 pb-3 space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h1 className="text-xl font-display font-bold text-white">Orders</h1>
            <div className="flex items-center gap-2">
              <div className="relative">
                <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                <input type="text" placeholder="Search orders..." value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} className="pl-9 pr-4 py-2 bg-navy-800 border border-navy-600 rounded-xl text-white placeholder-gray-500 text-sm focus:ring-2 focus:ring-gold-400 w-44" />
              </div>
              <button type="button" onClick={exportCSV} className="px-3 py-2 bg-navy-800 border border-navy-600 text-white rounded-xl text-xs font-medium hover:bg-navy-700">
                <svg className="w-4 h-4 inline mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                Export
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <input type="date" value={dateFrom} onChange={e => { setDateFrom(e.target.value); setPage(1) }} className="px-2 py-1.5 bg-navy-800 border border-navy-600 rounded-lg text-white text-xs focus:ring-2 focus:ring-gold-400" />
            <span className="text-gray-500 text-xs">to</span>
            <input type="date" value={dateTo} onChange={e => { setDateTo(e.target.value); setPage(1) }} className="px-2 py-1.5 bg-navy-800 border border-navy-600 rounded-lg text-white text-xs focus:ring-2 focus:ring-gold-400" />
            {(dateFrom || dateTo) && (
              <button type="button" onClick={() => { setDateFrom(''); setDateTo(''); setPage(1) }} className="text-xs text-gray-400 hover:text-white">Clear</button>
            )}
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {STATUS_FILTERS.map(s => (
              <button key={s} onClick={() => { setFilter(s); setPage(1) }} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${filter === s ? 'bg-gold-500 text-navy-900' : 'bg-navy-800 text-gray-400 hover:bg-navy-700 border border-navy-700'}`}>
                {STATUS_LABELS[s]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 md:px-5 pb-4 space-y-2">
          {paginated.length === 0 ? (
            <div className="text-gray-400 text-sm py-8 text-center">No orders match. Orders from retailers will appear here.</div>
          ) : (
            paginated.map((order, i) => {
              const total = order.order_items?.reduce((s, it) => s + (it.unit_price_at_order || 0) * (it.quantity || 0), 0) || 0
              const count = order.order_items?.length || 0
              const time = new Date(order.created_at).toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
              const isSelected = activeOrder?.id === order.id
              return (
                <div key={order.id || i} onClick={() => setSelectedOrder(order)} className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${isSelected ? 'border-gold-400 bg-navy-800' : 'border-navy-700 bg-navy-800/60 hover:border-navy-600'}`}>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full uppercase tracking-wider border ${STATUS_BADGE[order.status] || 'bg-gray-100 text-gray-600 border-gray-200'}`}>
                        {STATUS_LABELS[order.status] || order.status}
                      </span>
                      <span className="text-gray-500 text-xs">{time}</span>
                    </div>
                    {order.status === 'new' && (
                      <span className="text-[10px] text-gold-400 font-medium">Pending</span>
                    )}
                  </div>
                  <p className="text-white font-semibold text-sm">{order.retailer?.company || order.retailer?.name || order.retailer?.email?.split('@')[0]}</p>
                  <div className="flex items-center justify-between mt-1.5">
                    <p className="text-gray-400 text-xs">{count} items • ₹{total.toLocaleString('en-IN')}</p>
                    <p className="text-gray-500 text-[11px]">{order.eta ? `ETA: ${new Date(order.eta).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}` : ''}</p>
                  </div>
                  {order.tracking_number && <p className="text-[10px] text-gray-500 mt-1">Tracking: {order.tracking_number}</p>}
                </div>
              )
            })
          )}
        </div>

        {totalPages > 1 && (
          <div className="px-4 py-2 border-t border-navy-700 flex items-center justify-between">
            <span className="text-xs text-gray-500">{filtered.length} orders</span>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} className="p-1.5 rounded bg-navy-800 text-gray-400 hover:text-white disabled:opacity-40">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
              </button>
              <span className="px-2 text-xs text-white">{page}/{totalPages}</span>
              <button type="button" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages} className="p-1.5 rounded bg-navy-800 text-gray-400 hover:text-white disabled:opacity-40">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right panel: order detail */}
      <div className="w-full md:w-[360px] flex-shrink-0 flex flex-col min-h-0 border-t md:border-t-0 md:border-l border-gray-200">
        <OrderDetailPanel order={activeOrder} onUpdateStatus={updateStatus} onSaveNotes={saveNotes} onRefresh={loadOrders} />
      </div>
    </div>
  )
}

function OrderDetailPanel({ order, onUpdateStatus, onSaveNotes, onRefresh }) {
  const [showInvoice, setShowInvoice] = useState(false)
  const [showReject, setShowReject] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [showShip, setShowShip] = useState(false)
  const [trackingNumber, setTrackingNumber] = useState('')
  const [carrier, setCarrier] = useState('')
  const [notes, setNotes] = useState('')
  const [notesSaved, setNotesSaved] = useState(false)

  useEffect(() => {
    if (order) {
      setNotes(order.internal_notes || '')
      setNotesSaved(false)
    }
  }, [order?.id])

  if (!order) return <div className="w-full bg-cream-100 flex items-center justify-center text-gray-400 text-sm py-12">Select an order</div>

  const items = order.order_items || []
  const total = items.reduce((s, i) => s + (i.unit_price_at_order || 0) * (i.quantity || 0), 0)
  const goldRate = items[0]?.gold_rate_at_order

  async function handleReject() {
    if (!rejectReason.trim()) return
    await onUpdateStatus(order.id, 'rejected', order, { rejection_reason: rejectReason.trim() })
    setShowReject(false)
    setRejectReason('')
  }

  async function handleShip() {
    if (!trackingNumber.trim()) return
    await onUpdateStatus(order.id, 'shipped', order, { tracking_number: trackingNumber.trim(), carrier: carrier || null })
    setShowShip(false)
    setTrackingNumber('')
    setCarrier('')
  }

  async function handleSaveNotes() {
    await onSaveNotes(order.id, notes)
    setNotesSaved(true)
    setTimeout(() => setNotesSaved(false), 2000)
  }

  return (
    <>
      <div className="w-full bg-cream-100 flex flex-col overflow-hidden flex-1 min-h-0">
        <div className="px-5 py-4 border-b border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-display font-bold text-navy-900">Order #{order.id?.slice(0, 8).toUpperCase()}</h2>
              <p className="text-xs text-gray-500 mt-0.5">{order.retailer?.company || order.retailer?.name || 'Retailer'}</p>
            </div>
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full uppercase border ${STATUS_BADGE[order.status] || 'bg-gray-100 text-gray-600 border-gray-200'}`}>
              {STATUS_LABELS[order.status] || order.status}
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Items */}
          <div>
            <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Items ({items.length})</h3>
            <div className="space-y-2">
              {items.slice(0, 8).map((item, i) => (
                <div key={item.id || i} className="flex items-center gap-3 bg-white rounded-xl p-3">
                  <div className="w-10 h-10 bg-cream-200 rounded-lg flex items-center justify-center flex-shrink-0">
                    <span className="text-gold-600 text-xs font-bold">{item.products?.category?.[0] || '?'}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-navy-900 truncate">{item.products?.name || 'Product'}</p>
                    <p className="text-[10px] text-gray-500">{item.products?.sku} • Qty: {item.quantity}</p>
                  </div>
                  <p className="text-xs font-semibold text-navy-900">₹{((item.unit_price_at_order || 0) * (item.quantity || 0)).toLocaleString('en-IN')}</p>
                </div>
              ))}
            </div>
            <div className="flex justify-between mt-3 pt-3 border-t border-gray-200">
              <span className="text-xs font-medium text-gray-500">Total</span>
              <span className="text-sm font-bold text-navy-900">₹{total.toLocaleString('en-IN')}</span>
            </div>
          </div>

          {/* Gold rate at order */}
          {goldRate && (
            <div className="bg-navy-900 rounded-xl p-4">
              <p className="text-gold-400 text-[10px] font-bold uppercase tracking-wider">Gold Rate at Order</p>
              <p className="text-white text-lg font-bold mt-1">₹{Number(goldRate).toLocaleString('en-IN')} / g</p>
            </div>
          )}

          {/* Order info */}
          <div className="space-y-2.5">
            <div className="flex justify-between items-center">
              <span className="text-xs text-gray-500">Order Date</span>
              <span className="text-xs font-medium text-navy-900">{new Date(order.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs text-gray-500">ETA</span>
              <span className="text-xs font-medium text-navy-900">{order.eta ? new Date(order.eta).toLocaleDateString('en-IN', { month: 'long', day: 'numeric' }) : 'Not set'}</span>
            </div>
            {order.tracking_number && (
              <div className="flex justify-between items-center">
                <span className="text-xs text-gray-500">Tracking</span>
                <span className="text-xs font-medium text-navy-900">{order.carrier && `${order.carrier}: `}{order.tracking_number}</span>
              </div>
            )}
            {order.rejection_reason && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                <p className="text-xs font-semibold text-red-700">Rejection Reason</p>
                <p className="text-xs text-red-600 mt-1">{order.rejection_reason}</p>
              </div>
            )}
          </div>

          {/* Timeline */}
          <div>
            <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Timeline</h3>
            {[
              { label: 'Order Placed', done: true, date: order.created_at },
              { label: 'Accepted', done: ['accepted', 'in_production', 'shipped', 'delivered'].includes(order.status), date: order.status !== 'new' && order.status !== 'rejected' ? order.updated_at : null },
              { label: 'In Production', done: ['in_production', 'shipped', 'delivered'].includes(order.status) },
              { label: 'Shipped', done: ['shipped', 'delivered'].includes(order.status), date: order.shipped_at },
              { label: 'Delivered', done: order.status === 'delivered', date: order.delivered_at },
            ].filter(s => order.status !== 'rejected' || s.label === 'Order Placed').map((step, i, arr) => (
              <div key={i} className="flex items-start gap-3 pb-2 last:pb-0">
                <div className="flex flex-col items-center">
                  <div className={`w-3 h-3 rounded-full flex-shrink-0 border-2 ${step.done ? 'bg-gold-500 border-gold-500' : 'bg-white border-gray-300'}`} />
                  {i < arr.length - 1 && <div className={`w-0.5 h-4 ${step.done ? 'bg-gold-400' : 'bg-gray-200'}`} />}
                </div>
                <div className="-mt-0.5">
                  <p className={`text-xs font-medium ${step.done ? 'text-navy-900' : 'text-gray-400'}`}>{step.label}</p>
                  {step.date && <p className="text-[10px] text-gray-400">{new Date(step.date).toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>}
                </div>
              </div>
            ))}
            {order.status === 'rejected' && (
              <div className="flex items-start gap-3 pb-2">
                <div className="flex flex-col items-center">
                  <div className="w-3 h-3 rounded-full flex-shrink-0 border-2 bg-red-500 border-red-500" />
                </div>
                <p className="text-xs font-medium text-red-600 -mt-0.5">Rejected</p>
              </div>
            )}
          </div>

          {/* Internal notes */}
          <div>
            <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Internal Notes</h3>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="Add notes about this order..." rows={2} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs resize-none focus:ring-2 focus:ring-gold-400" />
            <div className="flex items-center justify-between mt-2">
              <button type="button" onClick={handleSaveNotes} className="text-xs text-gold-600 font-medium hover:underline">Save notes</button>
              {notesSaved && <span className="text-xs text-green-600">Saved!</span>}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="p-4 border-t border-gray-200 bg-white space-y-2">
          {order.status === 'new' && (
            <>
              <button onClick={() => onUpdateStatus(order.id, 'accepted', order)} className="w-full py-2.5 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 rounded-xl text-sm font-semibold hover:shadow-lg transition-all">Accept Order</button>
              <button onClick={() => setShowReject(true)} className="w-full py-2.5 border border-red-200 text-red-600 rounded-xl text-sm font-medium hover:bg-red-50 transition-colors">Reject Order</button>
            </>
          )}
          {['accepted', 'in_production'].includes(order.status) && (
            <button onClick={() => setShowShip(true)} className="w-full py-2.5 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 rounded-xl text-sm font-semibold hover:shadow-lg transition-all">Mark as Shipped</button>
          )}
          {order.status === 'shipped' && (
            <button onClick={() => onUpdateStatus(order.id, 'delivered', order)} className="w-full py-2.5 bg-gradient-to-r from-green-500 to-green-600 text-white rounded-xl text-sm font-semibold hover:shadow-lg transition-all">Mark as Delivered</button>
          )}
          <button type="button" onClick={() => setShowInvoice(true)} className="w-full py-2.5 border border-gray-200 text-gray-600 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors">
            {order.invoice_number ? 'View Invoice' : 'Preview Invoice'}
          </button>
        </div>
      </div>

      {/* Reject modal */}
      {showReject && (
        <Modal onClose={() => setShowReject(false)} title="Reject Order">
          <p className="text-sm text-gray-600 mb-4">Please provide a reason for rejecting this order. This will be visible to the retailer.</p>
          <textarea value={rejectReason} onChange={e => setRejectReason(e.target.value)} placeholder="e.g., Product out of stock, Unable to fulfill by requested date..." rows={3} className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm resize-none focus:ring-2 focus:ring-gold-400" />
          <div className="flex justify-end gap-3 mt-4">
            <button type="button" onClick={() => setShowReject(false)} className="px-4 py-2 text-sm text-gray-600">Cancel</button>
            <button type="button" onClick={handleReject} disabled={!rejectReason.trim()} className="px-5 py-2 bg-red-600 text-white rounded-xl text-sm font-semibold hover:bg-red-700 disabled:opacity-50">Reject Order</button>
          </div>
        </Modal>
      )}

      {/* Ship modal */}
      {showShip && (
        <Modal onClose={() => setShowShip(false)} title="Mark as Shipped">
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-navy-700 mb-1.5">Carrier</label>
              <select value={carrier} onChange={e => setCarrier(e.target.value)} className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm">
                <option value="">Select carrier...</option>
                {CARRIERS.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-navy-700 mb-1.5">Tracking Number *</label>
              <input type="text" value={trackingNumber} onChange={e => setTrackingNumber(e.target.value)} placeholder="e.g., AWB123456789" className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-gold-400" />
            </div>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setShowShip(false)} className="px-4 py-2 text-sm text-gray-600">Cancel</button>
              <button type="button" onClick={handleShip} disabled={!trackingNumber.trim()} className="px-5 py-2 bg-gold-500 text-navy-900 rounded-xl text-sm font-semibold hover:bg-gold-400 disabled:opacity-50">Confirm Shipment</button>
            </div>
          </div>
        </Modal>
      )}

      {showInvoice && <InvoiceModal order={order} onClose={() => setShowInvoice(false)} />}
    </>
  )
}

function Modal({ onClose, title, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-xl max-w-md w-full p-6">
        <h2 className="text-lg font-semibold text-navy-900 mb-4">{title}</h2>
        {children}
      </div>
    </div>
  )
}

function InvoiceModal({ order, onClose }) {
  const items = order?.order_items || []
  const total = items.reduce((s, i) => s + (i.unit_price_at_order || 0) * (i.quantity || 0), 0)
  const invoiceNumber = order?.invoice_number || `INV-${order?.id?.slice(0, 8).toUpperCase()}`
  const date = order?.created_at ? new Date(order.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' }) : '—'
  const billTo = order?.retailer?.company || order?.retailer?.name || order?.retailer?.email || '—'

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="p-4 border-b flex items-center justify-between">
          <h2 className="text-lg font-display font-bold text-navy-900">Invoice</h2>
          <div className="flex gap-2">
            <button type="button" onClick={() => window.print()} className="px-4 py-2 bg-gold-500 text-navy-900 rounded-xl text-sm font-semibold">Print / PDF</button>
            <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-200 rounded-xl text-sm">Close</button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-6">
          <div className="flex justify-between items-start mb-6">
            <div>
              <h1 className="text-2xl font-display font-bold text-navy-900">JewelShift</h1>
              <p className="text-sm text-gray-500">Wholesaler Invoice</p>
            </div>
            <div className="text-right">
              <p className="font-mono font-bold text-navy-900">{invoiceNumber}</p>
              <p className="text-xs text-gray-500 mt-1">Date: {date}</p>
            </div>
          </div>
          <div className="mb-6">
            <p className="text-xs text-gray-500 uppercase tracking-wider">Bill To</p>
            <p className="font-medium text-navy-900">{billTo}</p>
          </div>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b-2 border-navy-900">
                <th className="text-left py-2 font-medium text-navy-900">Item</th>
                <th className="text-right py-2 font-medium text-navy-900">Qty</th>
                <th className="text-right py-2 font-medium text-navy-900">Unit Price</th>
                <th className="text-right py-2 font-medium text-navy-900">Amount</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, i) => (
                <tr key={item.id || i} className="border-b border-gray-100">
                  <td className="py-2 text-navy-900">{item.products?.name || 'Product'}</td>
                  <td className="py-2 text-right">{item.quantity}</td>
                  <td className="py-2 text-right">₹{(item.unit_price_at_order || 0).toLocaleString('en-IN')}</td>
                  <td className="py-2 text-right font-medium">₹{((item.unit_price_at_order || 0) * (item.quantity || 0)).toLocaleString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex justify-end mt-4">
            <div className="text-right">
              <p className="text-sm text-gray-500">Total</p>
              <p className="text-xl font-bold text-navy-900">₹{total.toLocaleString('en-IN')}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
