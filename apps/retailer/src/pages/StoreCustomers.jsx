import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../context/ToastContext'

const TABS = ['pending', 'approved', 'rejected']

export default function StoreCustomers() {
  const { toast } = useToast()
  const [user, setUser] = useState(null)
  const [storeProfile, setStoreProfile] = useState(null)
  const [memberships, setMemberships] = useState([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('pending')
  const [acting, setActing] = useState(null) // id of row being updated
  const [showNoteFor, setShowNoteFor] = useState(null) // id for reject-with-note modal
  const [rejectNote, setRejectNote] = useState('')

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUser(user)
      if (user?.id) {
        supabase.from('profiles').select('company, name, city').eq('id', user.id).maybeSingle()
          .then(({ data }) => setStoreProfile(data))
      }
    })
  }, [])

  const load = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)

    // Step 1: load memberships
    const { data: rows, error } = await supabase
      .from('store_memberships')
      .select('id, customer_id, status, note, retailer_note, created_at')
      .eq('retailer_id', user.id)
      .order('created_at', { ascending: false })

    if (error || !rows) { setLoading(false); return }

    // Step 2: load customer profiles separately to avoid multi-FK ambiguity
    const customerIds = [...new Set(rows.map(r => r.customer_id))]
    let profileMap = {}
    if (customerIds.length > 0) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, full_name, email, phone, avatar_url')
        .in('id', customerIds)
      profiles?.forEach(p => { profileMap[p.id] = p })
    }

    setMemberships(rows.map(r => ({ ...r, customer: profileMap[r.customer_id] ?? null })))
    setLoading(false)
  }, [user?.id])

  useEffect(() => {
    load()
  }, [load])

  // Realtime updates
  useEffect(() => {
    if (!user?.id) return
    const channel = supabase
      .channel('retailer-memberships')
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'store_memberships',
        filter: `retailer_id=eq.${user.id}`,
      }, () => load())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [user?.id, load])

  async function handleApprove(id) {
    setActing(id)
    const { error } = await supabase
      .from('store_memberships')
      .update({ status: 'approved', retailer_note: null })
      .eq('id', id)
    setActing(null)
    if (error) {
      toast.error(error.message)
    } else {
      toast.success('Customer approved')
      load()
      // Send approval email (best-effort, don't block on it)
      const membership = memberships.find(m => m.id === id)
      if (membership?.customer?.email) {
        supabase.functions.invoke('notify-approval', {
          body: {
            customer_email: membership.customer.email,
            customer_name: membership.customer.full_name || null,
            store_name: storeProfile?.company || storeProfile?.name || 'our store',
            store_city: storeProfile?.city || null,
          },
        }).catch(() => {}) // ignore errors — email is best-effort
      }
    }
  }

  async function handleReject(id, note) {
    setActing(id)
    const { error } = await supabase
      .from('store_memberships')
      .update({ status: 'rejected', retailer_note: note?.trim() || null })
      .eq('id', id)
    setActing(null)
    setShowNoteFor(null)
    setRejectNote('')
    if (error) toast.error(error.message)
    else { toast.success('Customer rejected'); load() }
  }

  const filtered = memberships.filter(m => m.status === tab)
  const pendingCount = memberships.filter(m => m.status === 'pending').length

  function formatDate(d) {
    if (!d) return ''
    return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  }

  return (
    <div className="p-4 pb-8">
      <h1 className="text-xl font-display font-bold text-navy-900 mb-4">Store Customers</h1>

      {/* Tabs */}
      <div className="flex gap-2 mb-4">
        {TABS.map(t => {
          const count = memberships.filter(m => m.status === t).length
          const isPending = t === 'pending'
          return (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-2 rounded-xl text-sm font-medium transition-colors relative ${
                tab === t
                  ? 'bg-gold-500 text-navy-900'
                  : 'bg-white border border-gray-200 text-gray-600 hover:border-gold-300'
              }`}
            >
              {t.charAt(0).toUpperCase() + t.slice(1)}
              {count > 0 && (
                <span className={`ml-1.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-xs font-bold ${
                  tab === t
                    ? 'bg-navy-900 text-white'
                    : isPending
                    ? 'bg-red-500 text-white'
                    : 'bg-gray-200 text-gray-700'
                }`}>
                  {count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map(i => (
            <div key={i} className="bg-white rounded-xl border border-gray-100 p-4 animate-pulse">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-gray-200 rounded-full" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-gray-200 rounded w-1/2" />
                  <div className="h-3 bg-gray-200 rounded w-2/3" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-500">
          <svg className="w-12 h-12 mx-auto text-gray-300 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <p className="font-medium">No {tab} requests</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(m => {
            const customer = m.customer
            const displayName = customer?.full_name || customer?.email?.split('@')[0] || 'Customer'
            const initial = displayName[0]?.toUpperCase() || 'C'

            return (
              <div key={m.id} className="bg-white rounded-xl border border-gray-100 p-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-full flex-shrink-0 overflow-hidden bg-cream-200">
                    {customer?.avatar_url ? (
                      <img src={customer.avatar_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-gold-400 to-gold-500 text-navy-900 font-bold text-sm">
                        {initial}
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-navy-900 truncate">{displayName}</p>
                    {customer?.email && <p className="text-xs text-gray-500 truncate">{customer.email}</p>}
                    {customer?.phone && <p className="text-xs text-gray-500">{customer.phone}</p>}
                    <p className="text-[11px] text-gray-400 mt-0.5">Requested {formatDate(m.created_at)}</p>
                    {m.note && (
                      <p className="text-xs text-gray-600 mt-1 italic">"{m.note}"</p>
                    )}
                    {m.retailer_note && m.status === 'rejected' && (
                      <p className="text-xs text-red-500 mt-1">Your note: {m.retailer_note}</p>
                    )}
                  </div>
                </div>

                {m.status === 'pending' && (
                  <div className="flex gap-2 mt-3">
                    <button
                      onClick={() => handleApprove(m.id)}
                      disabled={acting === m.id}
                      className="flex-1 py-2 bg-green-600 text-white text-sm font-semibold rounded-lg hover:bg-green-700 disabled:opacity-50"
                    >
                      {acting === m.id ? '...' : 'Approve'}
                    </button>
                    <button
                      onClick={() => { setShowNoteFor(m.id); setRejectNote('') }}
                      disabled={acting === m.id}
                      className="flex-1 py-2 border border-red-200 text-red-600 text-sm font-semibold rounded-lg hover:bg-red-50 disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                )}

                {m.status === 'approved' && (
                  <div className="mt-3 flex gap-2">
                    <span className="px-2 py-0.5 text-xs bg-green-100 text-green-700 rounded-full font-medium">Approved</span>
                    <button
                      onClick={() => { setShowNoteFor(`reject-${m.id}`); setRejectNote('') }}
                      className="text-xs text-red-500 hover:underline"
                    >
                      Revoke access
                    </button>
                  </div>
                )}

                {m.status === 'rejected' && (
                  <div className="mt-3 flex gap-2">
                    <button
                      onClick={() => handleApprove(m.id)}
                      disabled={acting === m.id}
                      className="px-3 py-1.5 bg-green-600 text-white text-xs font-semibold rounded-lg hover:bg-green-700 disabled:opacity-50"
                    >
                      {acting === m.id ? '...' : 'Approve instead'}
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Reject / revoke modal */}
      {showNoteFor && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5">
            <h2 className="font-bold text-navy-900 mb-1">
              {showNoteFor.toString().startsWith('reject-') ? 'Revoke Access' : 'Reject Request'}
            </h2>
            <p className="text-sm text-gray-500 mb-3">Add an optional message to the customer (they will see this).</p>
            <textarea
              rows={3}
              value={rejectNote}
              onChange={e => setRejectNote(e.target.value)}
              placeholder="Optional: reason for rejection..."
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-300 mb-4"
            />
            <div className="flex gap-3">
              <button
                onClick={() => { setShowNoteFor(null); setRejectNote('') }}
                className="flex-1 py-2.5 border border-gray-200 text-gray-600 rounded-xl text-sm"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  const realId = showNoteFor.toString().replace('reject-', '')
                  handleReject(realId, rejectNote)
                }}
                className="flex-1 py-2.5 bg-red-600 text-white font-semibold rounded-xl text-sm hover:bg-red-700"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
