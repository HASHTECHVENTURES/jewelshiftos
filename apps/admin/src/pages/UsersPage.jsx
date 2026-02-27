import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../context/ToastContext'
import Pagination from '../components/Pagination'

const ROLES = ['admin', 'wholesaler', 'retailer', 'customer']
const STATUSES = ['pending', 'active', 'suspended']
const PAGE_SIZE = 25

const STATUS_COLORS = {
  pending: 'bg-amber-100 text-amber-800',
  active: 'bg-emerald-100 text-emerald-800',
  suspended: 'bg-red-100 text-red-800',
}

export default function UsersPage() {
  const { showToast } = useToast()
  const [users, setUsers] = useState([])
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [filterRole, setFilterRole] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [search, setSearch] = useState('')
  const [detailUser, setDetailUser] = useState(null)
  const [userOrders, setUserOrders] = useState([])
  const [savingRole, setSavingRole] = useState(null)
  const [savingStatus, setSavingStatus] = useState(null)

  useEffect(() => {
    const channel = supabase.channel('admin-users-live').on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => loadUsers()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [])

  useEffect(() => {
    loadUsers()
  }, [filterRole, filterStatus, page])

  async function loadUsers() {
    setLoading(true)
    const from = (page - 1) * PAGE_SIZE
    const to = from + PAGE_SIZE - 1
    let q = supabase.from('profiles').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range(from, to)
    if (filterRole) q = q.eq('role', filterRole)
    if (filterStatus) q = q.eq('account_status', filterStatus)
    const { data, count } = await q
    setTotalCount(count || 0)
    setUsers(data || [])
    setLoading(false)
  }

  async function openDetail(user) {
    setDetailUser(user)
    const { data } = await supabase.from('orders').select('id, status, total_amount, created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(20)
    setUserOrders(data || [])
  }

  async function changeRole(userId, newRole) {
    setSavingRole(userId)
    await supabase.from('profiles').update({ role: newRole, updated_at: new Date().toISOString() }).eq('id', userId)
    const { logActivity } = await import('../lib/activityLog')
    logActivity('User role changed', 'user', userId, { role: newRole }).catch(() => {})
    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u)))
    if (detailUser?.id === userId) setDetailUser((d) => ({ ...d, role: newRole }))
    setSavingRole(null)
    showToast('Role updated', 'success')
  }

  async function changeStatus(userId, newStatus) {
    setSavingStatus(userId)
    await supabase.from('profiles').update({ account_status: newStatus, updated_at: new Date().toISOString() }).eq('id', userId)
    const { logActivity } = await import('../lib/activityLog')
    logActivity('User status changed', 'user', userId, { account_status: newStatus }).catch(() => {})
    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, account_status: newStatus } : u)))
    if (detailUser?.id === userId) setDetailUser((d) => ({ ...d, account_status: newStatus }))
    setSavingStatus(null)
    showToast(`User ${newStatus === 'active' ? 'approved' : newStatus}`, 'success')
  }

  function exportCSV() {
    const headers = ['Email', 'Name', 'Company', 'Role', 'Phone', 'City', 'Created']
    const rows = filteredUsers().map((u) => [u.email, u.name ?? '', u.company ?? '', u.role, u.phone ?? '', u.city ?? '', u.created_at ?? ''])
    const csv = [headers.join(','), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `users-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  function filteredUsers() {
    if (!search.trim()) return users
    const s = search.toLowerCase()
    return users.filter((u) => [u.email, u.name, u.company].some((v) => (v || '').toLowerCase().includes(s)))
  }

  const list = filteredUsers()

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-semibold text-slate-800">Users</h2>
        <button onClick={exportCSV} className="px-3 py-1.5 bg-slate-200 text-slate-700 rounded text-sm hover:bg-slate-300">Export CSV</button>
      </div>
      <div className="flex flex-wrap gap-3">
        <input type="text" placeholder="Search email, name, company..." value={search} onChange={(e) => setSearch(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm w-64" />
        <select value={filterRole} onChange={(e) => setFilterRole(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm">
          <option value="">All roles</option>
          {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm">
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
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
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Email</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Name</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Company</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Role</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Status</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Created</th>
                  <th className="text-left px-4 py-2 font-medium text-slate-700">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.map((u) => (
                  <tr key={u.id} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="px-4 py-2 text-slate-800">{u.email}</td>
                    <td className="px-4 py-2 text-slate-700">{u.name || '—'}</td>
                    <td className="px-4 py-2 text-slate-700">{u.company || '—'}</td>
                    <td className="px-4 py-2"><span className="px-2 py-0.5 rounded text-xs bg-slate-100 text-slate-700">{u.role}</span></td>
                    <td className="px-4 py-2">
                      <span className={`px-2 py-0.5 rounded text-xs ${STATUS_COLORS[u.account_status] || STATUS_COLORS.active}`}>{u.account_status || 'active'}</span>
                    </td>
                    <td className="px-4 py-2 text-slate-500">{u.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}</td>
                    <td className="px-4 py-2 space-x-2">
                      <button type="button" onClick={() => openDetail(u)} className="text-indigo-600 hover:underline">Detail</button>
                      <select
                        value={u.role}
                        onChange={(e) => changeRole(u.id, e.target.value)}
                        disabled={savingRole === u.id}
                        className="text-xs border rounded px-1 py-0.5"
                      >
                        {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                      <select
                        value={u.account_status || 'active'}
                        onChange={(e) => changeStatus(u.id, e.target.value)}
                        disabled={savingStatus === u.id}
                        className="text-xs border rounded px-1 py-0.5"
                      >
                        {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {list.length === 0 && <p className="p-4 text-slate-500">No users match.</p>}
          <Pagination page={page} totalPages={Math.ceil(totalCount / PAGE_SIZE)} onPageChange={setPage} />
        </div>
      )}
      {detailUser && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setDetailUser(null)}>
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-start mb-4">
              <h3 className="font-semibold text-slate-800">User detail</h3>
              <button type="button" onClick={() => setDetailUser(null)} className="text-slate-500">✕</button>
            </div>
            <div className="text-sm space-y-2">
              <p><strong>Email:</strong> {detailUser.email}</p>
              <p><strong>Name:</strong> {detailUser.name || '—'}</p>
              <p><strong>Company:</strong> {detailUser.company || '—'}</p>
              <p><strong>Role:</strong> {detailUser.role}</p>
              <p><strong>Phone:</strong> {detailUser.phone || '—'}</p>
              <p><strong>City:</strong> {detailUser.city || '—'}</p>
              <p><strong>Created:</strong> {detailUser.created_at ? new Date(detailUser.created_at).toLocaleString() : '—'}</p>
            </div>
            <div className="mt-4">
              <strong className="text-sm">Recent orders ({userOrders.length})</strong>
              <ul className="mt-1 text-sm space-y-1">
                {userOrders.map((o) => (
                  <li key={o.id}>{o.id.slice(0, 8)}… {o.status} ₹{Number(o.total_amount || 0).toLocaleString('en-IN')} {o.created_at ? new Date(o.created_at).toLocaleDateString() : ''}</li>
                ))}
                {userOrders.length === 0 && <li className="text-slate-500">No orders.</li>}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
