import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { setSelectedRetailerId } from '../lib/retailerStore'

export default function StoreSelect({ onSelect }) {
  const [stores, setStores] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  useEffect(() => {
    supabase
      .from('profiles')
      .select('id, company, name, city, store_description, logo_url, avatar_url')
      .eq('role', 'retailer')
      .eq('account_status', 'active')
      .order('company', { ascending: true })
      .then(({ data }) => {
        setStores(data ?? [])
        setLoading(false)
      })
  }, [])

  function handleSelect(store) {
    setSelectedRetailerId(store.id)
    onSelect(store)
  }

  const filtered = stores.filter(s => {
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      (s.company || '').toLowerCase().includes(q) ||
      (s.name || '').toLowerCase().includes(q) ||
      (s.city || '').toLowerCase().includes(q)
    )
  })

  return (
    <div className="min-h-screen bg-cream-100">
      <div className="sticky top-0 z-10 bg-white border-b border-gray-100">
        <div className="px-4 py-4">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-9 h-9 bg-gradient-to-br from-gold-400 to-gold-500 rounded-lg flex items-center justify-center flex-shrink-0">
              <span className="text-navy-900 font-display font-bold text-sm">JS</span>
            </div>
            <span className="font-display font-bold text-navy-900 tracking-wide text-lg">JewelShift</span>
          </div>
          <h1 className="text-xl font-display font-bold text-navy-900 mb-1">Choose a Store</h1>
          <p className="text-sm text-gray-500 mb-3">Select the jewellery store you want to shop from</p>
          <div className="relative">
            <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              placeholder="Search stores..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-gold-400"
            />
          </div>
        </div>
      </div>

      <div className="p-4">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="bg-white rounded-2xl border border-gray-100 p-4 animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-gray-200 rounded-xl flex-shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-gray-200 rounded w-3/4" />
                    <div className="h-3 bg-gray-200 rounded w-1/2" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-gray-500">
            <svg className="w-14 h-14 mx-auto text-gray-300 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
            <p className="font-medium">No stores found</p>
            {search && <p className="text-sm mt-1">Try a different search</p>}
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map(store => {
              const displayName = store.company || store.name || 'Jewellery Store'
              const initial = displayName[0].toUpperCase()
              return (
                <button
                  key={store.id}
                  type="button"
                  onClick={() => handleSelect(store)}
                  className="w-full text-left bg-white rounded-2xl border border-gray-100 p-4 hover:border-gold-300 hover:shadow-sm transition-all active:scale-[0.98]"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl overflow-hidden flex-shrink-0 bg-cream-200">
                      {store.logo_url || store.avatar_url ? (
                        <img src={store.logo_url || store.avatar_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-gold-400 to-gold-500 text-navy-900 text-lg font-bold">
                          {initial}
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-navy-900 truncate">{displayName}</p>
                      {store.city && <p className="text-xs text-gray-500 mt-0.5">{store.city}</p>}
                      {store.store_description && (
                        <p className="text-xs text-gray-400 mt-0.5 truncate">{store.store_description}</p>
                      )}
                    </div>
                    <svg className="w-5 h-5 text-gray-300 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
