import { NavLink, useLocation } from 'react-router-dom'
import { useCart } from '../context/CartContext'
import { useWishlist } from '../context/WishlistContext'

export default function Layout({ profile, storeProfile, storeName, onChangeStore, children }) {
  const { count } = useCart()
  const { wishlistCount } = useWishlist()
  const location = useLocation()

  const nav = [
    { path: '/', label: 'Home', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
    { path: '/wishlist', label: 'Wishlist', icon: 'M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z' },
    { path: '/gold-savings', label: 'Gold', icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
    { path: '/orders', label: 'Orders', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01' },
    { path: '/account', label: 'Account', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
  ]

  const logoUrl = storeProfile?.logo_url
  const displayName = storeName || 'JewelShift'
  const initials = displayName.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()

  return (
    <div className="min-h-screen flex flex-col bg-cream-100 pb-20">
      <header className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-gray-100">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <NavLink to="/" className="flex items-center gap-2 min-w-0">
              {logoUrl ? (
                <img src={logoUrl} alt="" className="w-9 h-9 object-cover rounded-lg flex-shrink-0" />
              ) : (
                <div className="w-9 h-9 bg-gradient-to-br from-gold-400 to-gold-500 rounded-lg flex items-center justify-center flex-shrink-0">
                  <span className="text-navy-900 font-display font-bold text-sm">{initials}</span>
                </div>
              )}
              <span className="font-display font-bold text-navy-900 tracking-wide truncate">{displayName}</span>
            </NavLink>
            {onChangeStore && (
              <button
                type="button"
                onClick={onChangeStore}
                className="flex-shrink-0 text-[10px] text-gray-400 hover:text-gold-600 border border-gray-200 rounded-md px-1.5 py-0.5 leading-none transition-colors"
                title="Change store"
              >
                change
              </button>
            )}
          </div>
          <div className="flex items-center gap-1">
            <NavLink to="/wishlist" className="relative p-2 rounded-xl text-navy-700 hover:bg-cream-200 transition-colors">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
              </svg>
              {wishlistCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center bg-red-500 text-white text-xs font-bold rounded-full">{wishlistCount > 99 ? '99+' : wishlistCount}</span>
              )}
            </NavLink>
            <NavLink to="/cart" className="relative p-2 rounded-xl text-navy-700 hover:bg-cream-200 transition-colors">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
              {count > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center bg-gold-500 text-navy-900 text-xs font-bold rounded-full">{count > 99 ? '99+' : count}</span>
              )}
            </NavLink>
          </div>
        </div>
      </header>

      <main className="flex-1 min-w-0">
        {children}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 safe-area-pb flex items-center justify-around py-2 z-20">
        {nav.map(({ path, label, icon }) => {
          const active = path === '/' ? location.pathname === '/' : location.pathname.startsWith(path)
          return (
            <NavLink
              key={path}
              to={path}
              className={`flex flex-col items-center gap-0.5 py-2 px-2 rounded-xl transition-colors min-w-0 ${active ? 'text-gold-600' : 'text-gray-500 hover:text-navy-700'}`}
            >
              <svg className="w-6 h-6 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d={icon} /></svg>
              <span className="text-[10px] font-medium truncate w-full text-center">{label}</span>
            </NavLink>
          )
        })}
      </nav>
    </div>
  )
}
