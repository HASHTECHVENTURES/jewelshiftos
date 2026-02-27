import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../context/ToastContext'

const TYPE_LABELS = {
  new_signup: 'New signup',
  failed_payment: 'Failed payment',
  refund_request: 'Refund request',
  low_stock: 'Low stock',
  flagged_product: 'Flagged product',
  system: 'System',
}

const TYPE_COLORS = {
  new_signup: 'bg-blue-100 text-blue-800',
  failed_payment: 'bg-red-100 text-red-800',
  refund_request: 'bg-amber-100 text-amber-800',
  low_stock: 'bg-orange-100 text-orange-800',
  flagged_product: 'bg-purple-100 text-purple-800',
  system: 'bg-slate-100 text-slate-800',
}

export default function NotificationsPage() {
  const { showToast } = useToast()
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(true)
  const [filterType, setFilterType] = useState('')
  const [filterRead, setFilterRead] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    let q = supabase.from('admin_notifications').select('*').order('created_at', { ascending: false }).limit(100)
    if (filterType) q = q.eq('type', filterType)
    if (filterRead === 'unread') q = q.eq('is_read', false)
    if (filterRead === 'read') q = q.eq('is_read', true)
    const { data } = await q
    setNotifications(data || [])
    setLoading(false)
  }, [filterType, filterRead])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    const channel = supabase.channel('admin-notifications-live').on('postgres_changes', { event: '*', schema: 'public', table: 'admin_notifications' }, () => load()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [load])

  async function markRead(id) {
    await supabase.from('admin_notifications').update({ is_read: true }).eq('id', id)
    setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, is_read: true } : n))
  }

  async function markAllRead() {
    const unreadIds = notifications.filter((n) => !n.is_read).map((n) => n.id)
    if (unreadIds.length === 0) return
    await supabase.from('admin_notifications').update({ is_read: true }).in('id', unreadIds)
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })))
    showToast('All marked as read', 'success')
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-7 w-40 bg-slate-200 animate-pulse rounded" />
        <div className="bg-white rounded-lg shadow border border-slate-200 p-6 space-y-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-16 bg-slate-100 animate-pulse rounded" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold text-slate-800">Notifications</h2>
          {unreadCount > 0 && (
            <span className="px-2 py-0.5 text-xs bg-red-500 text-white rounded-full">{unreadCount}</span>
          )}
        </div>
        <button type="button" onClick={markAllRead} disabled={unreadCount === 0} className="px-3 py-1.5 bg-slate-200 text-slate-700 rounded text-sm hover:bg-slate-300 disabled:opacity-50">Mark all read</button>
      </div>

      <div className="flex gap-3">
        <select value={filterType} onChange={(e) => setFilterType(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm">
          <option value="">All types</option>
          {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={filterRead} onChange={(e) => setFilterRead(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm">
          <option value="">All</option>
          <option value="unread">Unread</option>
          <option value="read">Read</option>
        </select>
      </div>

      <div className="bg-white rounded-lg shadow border border-slate-200 divide-y divide-slate-100">
        {notifications.map((n) => (
          <div key={n.id} className={`p-4 flex items-start gap-4 ${n.is_read ? 'bg-white' : 'bg-blue-50/30'}`}>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span className={`px-2 py-0.5 text-xs rounded ${TYPE_COLORS[n.type] || 'bg-slate-100 text-slate-800'}`}>{TYPE_LABELS[n.type] || n.type}</span>
                <span className="text-xs text-slate-500">{n.created_at ? new Date(n.created_at).toLocaleString() : ''}</span>
              </div>
              <h4 className="font-medium text-slate-800">{n.title}</h4>
              {n.message && <p className="text-sm text-slate-600 mt-1">{n.message}</p>}
              {n.data && (
                <pre className="text-xs text-slate-500 mt-2 bg-slate-50 p-2 rounded overflow-auto max-h-24">{JSON.stringify(n.data, null, 2)}</pre>
              )}
            </div>
            {!n.is_read && (
              <button type="button" onClick={() => markRead(n.id)} className="text-xs text-indigo-600 hover:underline shrink-0">Mark read</button>
            )}
          </div>
        ))}
        {notifications.length === 0 && (
          <p className="p-6 text-center text-slate-500">No notifications</p>
        )}
      </div>
    </div>
  )
}
