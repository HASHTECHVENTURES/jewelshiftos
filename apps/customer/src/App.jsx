import { Routes, Route, Navigate } from 'react-router-dom'
import { useEffect, useState, useCallback } from 'react'
import { supabase } from './lib/supabase'
import { getSelectedRetailerId, setSelectedRetailerId, clearSelectedRetailer } from './lib/retailerStore'
import { CartProvider } from './context/CartContext'
import { ToastProvider } from './context/ToastContext'
import { WishlistProvider } from './context/WishlistContext'
import StoreSelect from './pages/StoreSelect'
import Login from './pages/Login'
import StorePending from './pages/StorePending'
import StoreRejected from './pages/StoreRejected'
import Layout from './components/Layout'
import Catalog from './pages/Catalog'
import ProductDetail from './pages/ProductDetail'
import Cart from './pages/Cart'
import Checkout from './pages/Checkout'
import OrderConfirmation from './pages/OrderConfirmation'
import Orders from './pages/Orders'
import OrderDetail from './pages/OrderDetail'
import GoldSavings from './pages/GoldSavings'
import Wishlist from './pages/Wishlist'
import Addresses from './pages/Addresses'
import Account from './pages/Account'

function App() {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [storeProfile, setStoreProfile] = useState(null)
  const [retailerId, setRetailerId] = useState(() => getSelectedRetailerId())
  const [membership, setMembership] = useState(null)
  const [membershipLoading, setMembershipLoading] = useState(false)
  const [loading, setLoading] = useState(true)

  // Emergency escape: force stop loading after 3 seconds no matter what
  useEffect(() => {
    const emergency = setTimeout(() => {
      console.log('[EMERGENCY] Forcing loading=false')
      setLoading(false)
    }, 3000)
    return () => clearTimeout(emergency)
  }, [])

  const [lastFetchedUserId, setLastFetchedUserId] = useState(null)

  useEffect(() => {
    let cancelled = false

    console.log('[AUTH] Starting auth check...')

    const sessionPromise = supabase.auth.getSession()
    const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('auth_timeout')), 2500))

    Promise.race([sessionPromise, timeoutPromise])
      .then((result) => {
        if (cancelled) return
        console.log('[AUTH] Got session:', result)
        const session = result?.data?.session ?? null
        setUser(session?.user ?? null)
        if (session?.user) {
          console.log('[AUTH] User found, fetching profile...')
          setLastFetchedUserId(session.user.id)
          fetchProfile(session.user.id)
        } else {
          console.log('[AUTH] No user, clearing loading')
          setLoading(false)
        }
      })
      .catch((err) => {
        console.log('[AUTH] Error or timeout:', err.message)
        if (!cancelled) {
          setUser(null)
          setLoading(false)
        }
      })

    const fallback = setTimeout(() => {
      if (!cancelled) {
        console.log('[AUTH] Fallback timeout, forcing loading=false')
        setLoading(false)
      }
    }, 4000)

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      console.log('[AUTH] onAuthStateChange:', _event)
      setUser(session?.user ?? null)
      if (session?.user) {
        // Only fetch if we haven't fetched this user yet (avoid re-fetch loop)
        if (session.user.id !== lastFetchedUserId) {
          console.log('[AUTH] New user detected, fetching profile')
          setLastFetchedUserId(session.user.id)
          fetchProfile(session.user.id)
        } else {
          console.log('[AUTH] Same user, skipping redundant profile fetch')
        }
      } else {
        setProfile(null)
        setMembership(null)
        setLoading(false)
      }
    })
    return () => {
      cancelled = true
      clearTimeout(fallback)
      subscription?.unsubscribe()
    }
  }, [lastFetchedUserId])

  useEffect(() => {
    if (retailerId) fetchStoreProfile(retailerId)
    else setStoreProfile(null)
  }, [retailerId])

  // When both user and retailer are known, check/create membership
  useEffect(() => {
    if (user && retailerId && profile?.role === 'customer') {
      checkMembership(user.id, retailerId)
    } else if (user && retailerId && profile) {
      // non-customer role: skip membership check
      setMembership({ status: 'approved' })
    }
  }, [user?.id, retailerId, profile?.role])

  async function fetchProfile(userId) {
    try {
      console.log('[PROFILE] Fetching profile for:', userId)
      const res = await Promise.race([
        supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000)),
      ])
      console.log('[PROFILE] Got profile:', res?.data)
      setProfile(res?.data ?? null)
    } catch (err) {
      console.log('[PROFILE] Error or timeout:', err.message)
      setProfile(null)
    } finally {
      console.log('[PROFILE] Clearing loading')
      setLoading(false)
    }
  }

  async function fetchStoreProfile(id) {
    const { data } = await supabase.from('profiles').select('id, company, name, city, logo_url, avatar_url, store_description, store_banner_url, store_contact_phone, store_contact_email, store_address, business_name').eq('id', id).maybeSingle()
    setStoreProfile(data || null)
  }

  const checkMembership = useCallback(async (customerId, retId) => {
    setMembershipLoading(true)
    try {
      const { data } = await supabase
        .from('store_memberships')
        .select('*')
        .eq('customer_id', customerId)
        .eq('retailer_id', retId)
        .maybeSingle()

      if (data) {
        setMembership(data)
      } else {
        const { data: created } = await supabase
          .from('store_memberships')
          .insert({ customer_id: customerId, retailer_id: retId, status: 'pending' })
          .select()
          .single()
        setMembership(created || { status: 'pending' })
      }
    } catch {
      setMembership({ status: 'pending' })
    } finally {
      setMembershipLoading(false)
    }
  }, [])

  // Realtime: auto-update when retailer approves or rejects
  useEffect(() => {
    if (!user?.id || !retailerId || !membership?.id) return
    const channel = supabase
      .channel(`membership-${membership.id}`)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'store_memberships',
        filter: `id=eq.${membership.id}`,
      }, payload => {
        setMembership(payload.new)
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [user?.id, retailerId, membership?.id])

  function handleStoreSelect(store) {
    setSelectedRetailerId(store.id)
    setRetailerId(store.id)
    setStoreProfile(store)
    setMembership(null)
  }

  function handleChangeStore() {
    clearSelectedRetailer()
    setRetailerId(null)
    setStoreProfile(null)
    setMembership(null)
  }

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-cream-100">
      <div className="w-12 h-12 border-4 border-gold-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )

  // Step 1: pick a store
  if (!retailerId) {
    return <StoreSelect onSelect={handleStoreSelect} />
  }

  // Step 2: login / signup
  if (!user) return (
    <Routes>
      <Route path="/login" element={<Login storeProfile={storeProfile} onChangeStore={handleChangeStore} />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  )

  if (profile?.role === 'wholesaler' || profile?.role === 'admin') return (
    <div className="min-h-screen flex items-center justify-center bg-cream-100 p-4">
      <div className="text-center">
        <h2 className="text-xl font-semibold text-navy-900 mb-2">Wrong app</h2>
        <p className="text-gray-600 mb-4">This is the Customer app. Use the appropriate app for your account.</p>
        <button onClick={() => supabase.auth.signOut()} className="px-6 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700">Sign out</button>
      </div>
    </div>
  )

  if (profile?.role === 'retailer') return (
    <div className="min-h-screen flex items-center justify-center bg-cream-100 p-4">
      <div className="text-center">
        <h2 className="text-xl font-semibold text-navy-900 mb-2">Wrong app</h2>
        <p className="text-gray-600 mb-4">This is the Customer app. Use the Retail app for your store.</p>
        <button onClick={() => supabase.auth.signOut()} className="px-6 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700">Sign out</button>
      </div>
    </div>
  )

  // Step 3: check membership (only for logged-in customers with a valid profile)
  if (user && profile?.role === 'customer' && retailerId) {
    if (membershipLoading || !membership) return (
      <div className="min-h-screen flex items-center justify-center bg-cream-100">
        <div className="w-12 h-12 border-4 border-gold-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )

    if (membership.status === 'pending') {
      return <StorePending storeProfile={storeProfile} onChangeStore={handleChangeStore} />
    }

    if (membership.status === 'rejected') {
      return <StoreRejected storeProfile={storeProfile} retailerNote={membership.retailer_note} onChangeStore={handleChangeStore} />
    }
  }

  // Step 4: approved (or non-customer role) — full app
  const storeName = storeProfile?.company || storeProfile?.name

  return (
    <ToastProvider>
      <WishlistProvider retailerId={retailerId}>
        <CartProvider>
          <Layout profile={profile} storeProfile={storeProfile} storeName={storeName} onChangeStore={handleChangeStore}>
            <Routes>
              <Route path="/" element={<Catalog retailerId={retailerId} storeProfile={storeProfile} />} />
              <Route path="/product/:id" element={<ProductDetail retailerId={retailerId} />} />
              <Route path="/cart" element={<Cart />} />
              <Route path="/checkout" element={<Checkout retailerId={retailerId} />} />
              <Route path="/order-confirmation/:id" element={<OrderConfirmation />} />
              <Route path="/orders" element={<Orders />} />
              <Route path="/orders/:id" element={<OrderDetail />} />
              <Route path="/gold-savings" element={<GoldSavings retailerId={retailerId} />} />
              <Route path="/wishlist" element={<Wishlist retailerId={retailerId} />} />
              <Route path="/addresses" element={<Addresses />} />
              <Route path="/account" element={<Account profile={profile} storeProfile={storeProfile} onProfileUpdate={fetchProfile} onChangeStore={handleChangeStore} />} />
              <Route path="/login" element={<Navigate to="/" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        </CartProvider>
      </WishlistProvider>
    </ToastProvider>
  )
}

export default App
