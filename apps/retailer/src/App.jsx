import { Routes, Route, Navigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import { CartProvider } from './context/CartContext'
import { ToastProvider } from './context/ToastContext'
import Login from './pages/Login'
import Layout from './components/Layout'
import Catalog from './pages/Catalog'
import ProductDetail from './pages/ProductDetail'
import Cart from './pages/Cart'
import Checkout from './pages/Checkout'
import Orders from './pages/Orders'
import OrderDetail from './pages/OrderDetail'
import Account from './pages/Account'
import StoreProducts from './pages/StoreProducts'
import CustomerOrders from './pages/CustomerOrders'
import StoreCustomers from './pages/StoreCustomers'
import GoldSavings from './pages/GoldSavings'
import StoreSettings from './pages/StoreSettings'

function App() {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null)
      if (session?.user) fetchProfile(session.user.id)
      else setLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      if (session?.user) fetchProfile(session.user.id)
      else { setProfile(null); setLoading(false) }
    })
    return () => subscription?.unsubscribe()
  }, [])

  async function fetchProfile(userId) {
    const id = userId || user?.id
    if (!id) return
    const { data } = await supabase.from('profiles').select('*').eq('id', id).maybeSingle()
    setProfile(data)
    setLoading(false)
  }

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-cream-100">
      <div className="w-12 h-12 border-4 border-gold-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )

  if (!user) return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  )

  // Optional: block wholesaler/admin from using retailer app
  if (profile?.role === 'wholesaler' || profile?.role === 'admin') return (
    <div className="min-h-screen flex items-center justify-center bg-cream-100">
      <div className="bg-white p-8 rounded-xl shadow-lg text-center max-w-md">
        <h2 className="text-xl font-semibold text-navy-900 mb-2">Wrong app</h2>
        <p className="text-gray-600 mb-4">This is the Retail app. Use the appropriate app for your account.</p>
        <button onClick={() => supabase.auth.signOut()} className="px-6 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700">Sign out</button>
      </div>
    </div>
  )

  return (
    <ToastProvider>
      <CartProvider>
        <Layout profile={profile}>
          <Routes>
            <Route path="/" element={<Catalog />} />
            <Route path="/product/:id" element={<ProductDetail />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/orders" element={<Orders />} />
            <Route path="/orders/:id" element={<OrderDetail />} />
            <Route path="/account" element={<Account profile={profile} onProfileUpdate={fetchProfile} />} />
            <Route path="/store/products" element={<StoreProducts />} />
            <Route path="/store/orders" element={<CustomerOrders />} />
            <Route path="/store/customers" element={<StoreCustomers />} />
            <Route path="/store/gold-savings" element={<GoldSavings />} />
            <Route path="/store/settings" element={<StoreSettings profile={profile} onProfileUpdate={fetchProfile} />} />
            <Route path="/login" element={<Navigate to="/" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </CartProvider>
    </ToastProvider>
  )
}

export default App
