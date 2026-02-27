import { useState, useRef } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

const NAV = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/analytics', label: 'Analytics', end: true },
  { to: '/orders', label: 'Orders', end: false },
  { to: '/users', label: 'Users', end: false },
  { to: '/wholesalers', label: 'Wholesalers', end: true },
  { to: '/retailers', label: 'Retailers', end: true },
  { to: '/products', label: 'Products', end: true },
  { to: '/gold-rate', label: 'Gold rate', end: true },
  { to: '/payments', label: 'Payments', end: true },
  { to: '/settlements', label: 'Settlements', end: true },
  { to: '/reports', label: 'Reports', end: true },
  { to: '/activity', label: 'Activity', end: true },
  { to: '/notifications', label: 'Notifications', end: true },
  { to: '/settings', label: 'Settings', end: true },
]

export default function AdminLayout({ profile, children }) {
  const navigate = useNavigate()
  const [searchQuery, setSearchQuery] = useState('')
  const [searching, setSearching] = useState(false)

  const [searchResults, setSearchResults] = useState(null)
  const [searchFocused, setSearchFocused] = useState(false)

  async function runSearch(q) {
    if (!q || q.length < 2) { setSearchResults(null); return }
    try {
      const uuidLike = /^[0-9a-f-]{8,36}$/i.test(q)
      let orders = []
      if (uuidLike && q.length >= 8) {
        const { data } = await supabase.from('orders').select('id').ilike('id', `%${q.slice(0, 8)}%`).limit(5)
        orders = data || []
      }
      const { data: users } = await supabase.from('profiles').select('id, email, company, name, role').or(`email.ilike.%${q}%,company.ilike.%${q}%,name.ilike.%${q}%`).limit(5)
      setSearchResults({ users: users || [], orders })
    } catch (_) {
      setSearchResults(null)
    }
  }

  const searchDebounce = useRef(null)
  function onSearchChange(val) {
    setSearchQuery(val)
    if (searchDebounce.current) clearTimeout(searchDebounce.current)
    searchDebounce.current = setTimeout(() => runSearch(val.trim()), 300)
    if (!val.trim()) setSearchResults(null)
  }

  async function handleGlobalSearch(e) {
    e.preventDefault()
    const q = searchQuery.trim()
    if (!q) return
    setSearching(true)
    try {
      const uuidLike = /^[0-9a-f-]{8,36}$/i.test(q)
      if (uuidLike && q.length >= 8) {
        const { data: order } = await supabase.from('orders').select('id').ilike('id', `%${q.slice(0, 8)}%`).limit(1).single()
        if (order) {
          navigate(`/orders?highlight=${order.id}`)
          setSearchQuery('')
          setSearchResults(null)
          setSearching(false)
          return
        }
      }
      const { data: users } = await supabase.from('profiles').select('id, email, company, role').or(`email.ilike.%${q}%,company.ilike.%${q}%,name.ilike.%${q}%`).limit(5)
      if (users?.length === 1) {
        const u = users[0]
        if (u.role === 'wholesaler') navigate('/wholesalers')
        else if (u.role === 'retailer') navigate('/retailers')
        else navigate('/users')
        setSearchQuery('')
        setSearchResults(null)
      } else if (users?.length > 1) {
        navigate(`/users?search=${encodeURIComponent(q)}`)
        setSearchQuery('')
        setSearchResults(null)
      } else {
        navigate(`/orders?search=${encodeURIComponent(q)}`)
        setSearchQuery('')
        setSearchResults(null)
      }
    } catch (_) {
      navigate(`/orders?search=${encodeURIComponent(q)}`)
      setSearchQuery('')
      setSearchResults(null)
    }
    setSearching(false)
  }

  return (
    <div className="min-h-screen bg-slate-100 flex">
      <aside className="w-56 bg-slate-800 text-white flex flex-col shrink-0">
        <div className="p-4 border-b border-slate-700">
          <h1 className="font-semibold text-lg">JewelShift Admin</h1>
        </div>
        <nav className="p-2 flex-1 overflow-y-auto">
          {NAV.map(({ to, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `block px-3 py-2 rounded-md text-sm font-medium ${isActive ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-700 hover:text-white'}`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-6 py-3 flex items-center gap-4 shrink-0">
          <form onSubmit={handleGlobalSearch} className="flex-1 max-w-xl relative">
            <input
              type="search"
              placeholder="Search by email, order ID, or company..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
            {searchFocused && searchResults && (searchResults.users.length > 0 || searchResults.orders.length > 0) && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-50 py-2 max-h-64 overflow-y-auto">
                {searchResults.users.slice(0, 5).map((u) => (
                  <button key={u.id} type="button" className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 flex justify-between" onMouseDown={(e) => { e.preventDefault(); setSearchQuery(''); setSearchResults(null); navigate(u.role === 'wholesaler' ? '/wholesalers' : u.role === 'retailer' ? '/retailers' : '/users'); }}>
                    <span className="text-slate-800">{u.email}</span>
                    <span className="text-slate-500 text-xs">{u.role}</span>
                  </button>
                ))}
                {searchResults.orders.slice(0, 5).map((o) => (
                  <button key={o.id} type="button" className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 font-mono text-xs" onMouseDown={(e) => { e.preventDefault(); setSearchQuery(''); setSearchResults(null); navigate('/orders?highlight=' + o.id); }}>
                    Order {o.id.slice(0, 8)}…
                  </button>
                ))}
              </div>
            )}
          </form>
          <span className="text-sm text-slate-600 truncate">{profile?.email}</span>
          <button
            type="button"
            onClick={() => supabase.auth.signOut()}
            className="text-sm text-indigo-600 hover:text-indigo-800 font-medium"
          >
            Sign out
          </button>
        </header>
        <main className="flex-1 p-6 overflow-auto">{children}</main>
      </div>
    </div>
  )
}
