import { Routes, Route, Navigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import Login from './pages/Login'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import Inventory from './pages/Inventory'
import Orders from './pages/Orders'
import Clients from './pages/Clients'
import Pricing from './pages/Pricing'
import Offers from './pages/Offers'
import Reports from './pages/Reports'
import Settings from './pages/Settings'
import Settlements from './pages/Settlements'

function App() {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [profileError, setProfileError] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setProfileError(null)
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null)
      if (session?.user) fetchProfile(session.user.id)
      else setLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      setProfileError(null)
      if (session?.user) fetchProfile(session.user.id)
      else { setProfile(null); setLoading(false) }
    })
    return () => subscription?.unsubscribe()
  }, [])

  async function fetchProfile(userId) {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    if (error) { setProfile(null); setProfileError(error.message) }
    else { setProfile(data); setProfileError(null) }
    setLoading(false)
  }

  if (loading) return <Loader />

  if (!user) return <Routes><Route path="/login" element={<Login />} /><Route path="*" element={<Navigate to="/login" replace />} /></Routes>

  if (profileError || profile?.role !== 'wholesaler') return <AccessDenied profileError={profileError} />

  return (
    <Layout profile={profile}>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/inventory" element={<Inventory />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/clients" element={<Clients />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/offers" element={<Offers />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/settings" element={<Settings profile={profile} />} />
        <Route path="/settlements" element={<Settlements />} />
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}

function Loader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-cream-100">
      <div className="w-12 h-12 border-4 border-gold-500 border-t-transparent rounded-full animate-spin"></div>
    </div>
  )
}

function AccessDenied({ profileError }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-cream-100">
      <div className="bg-white p-8 rounded-xl shadow-lg text-center max-w-md">
        <h2 className="text-xl font-semibold text-navy-900 mb-2">{profileError ? 'Profile Error' : 'Access Denied'}</h2>
        <p className="text-gray-600 mb-4">{profileError || 'This app is for wholesaler accounts only.'}</p>
        <button onClick={() => supabase.auth.signOut()} className="px-6 py-2 bg-navy-800 text-white rounded-lg hover:bg-navy-700">Sign out</button>
      </div>
    </div>
  )
}

export default App
