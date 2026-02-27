import { Routes, Route, Navigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import { ToastProvider } from './context/ToastContext'
import AdminLayout from './components/AdminLayout'
import Login from './pages/Login'
import DashboardPage from './pages/DashboardPage'
import OrdersPage from './pages/OrdersPage'
import UsersPage from './pages/UsersPage'
import WholesalersPage from './pages/WholesalersPage'
import RetailersPage from './pages/RetailersPage'
import ProductsPage from './pages/ProductsPage'
import GoldRatePage from './pages/GoldRatePage'
import PaymentsPage from './pages/PaymentsPage'
import ReportsPage from './pages/ReportsPage'
import AnalyticsPage from './pages/AnalyticsPage'
import SettlementsPage from './pages/SettlementsPage'
import ActivityPage from './pages/ActivityPage'
import NotificationsPage from './pages/NotificationsPage'
import SettingsPage from './pages/SettingsPage'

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
      else setProfile(null)
      setLoading(false)
    })

    return () => subscription?.unsubscribe()
  }, [])

  async function fetchProfile(userId) {
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).single()
    setProfile(data)
    setLoading(false)
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <p className="text-slate-600">Loading...</p>
      </div>
    )
  }

  const isAdmin = profile?.role === 'admin'

  return (
    <ToastProvider>
    <Routes>
      <Route path="/login" element={user && isAdmin ? <Navigate to="/" replace /> : user && !isAdmin ? <NotAdmin /> : <Login />} />
      <Route path="/" element={user && isAdmin ? <AdminLayout profile={profile}><DashboardPage /></AdminLayout> : user ? <NotAdmin /> : <Navigate to="/login" replace />} />
      <Route path="/orders" element={user && isAdmin ? <AdminLayout profile={profile}><OrdersPage /></AdminLayout> : user ? <NotAdmin /> : <Navigate to="/login" replace />} />
      <Route path="/users" element={user && isAdmin ? <AdminLayout profile={profile}><UsersPage /></AdminLayout> : user ? <NotAdmin /> : <Navigate to="/login" replace />} />
      <Route path="/wholesalers" element={user && isAdmin ? <AdminLayout profile={profile}><WholesalersPage /></AdminLayout> : user ? <NotAdmin /> : <Navigate to="/login" replace />} />
      <Route path="/retailers" element={user && isAdmin ? <AdminLayout profile={profile}><RetailersPage /></AdminLayout> : user ? <NotAdmin /> : <Navigate to="/login" replace />} />
      <Route path="/products" element={user && isAdmin ? <AdminLayout profile={profile}><ProductsPage /></AdminLayout> : user ? <NotAdmin /> : <Navigate to="/login" replace />} />
      <Route path="/gold-rate" element={user && isAdmin ? <AdminLayout profile={profile}><GoldRatePage /></AdminLayout> : user ? <NotAdmin /> : <Navigate to="/login" replace />} />
      <Route path="/payments" element={user && isAdmin ? <AdminLayout profile={profile}><PaymentsPage /></AdminLayout> : user ? <NotAdmin /> : <Navigate to="/login" replace />} />
      <Route path="/reports" element={user && isAdmin ? <AdminLayout profile={profile}><ReportsPage /></AdminLayout> : user ? <NotAdmin /> : <Navigate to="/login" replace />} />
      <Route path="/analytics" element={user && isAdmin ? <AdminLayout profile={profile}><AnalyticsPage /></AdminLayout> : user ? <NotAdmin /> : <Navigate to="/login" replace />} />
      <Route path="/settlements" element={user && isAdmin ? <AdminLayout profile={profile}><SettlementsPage /></AdminLayout> : user ? <NotAdmin /> : <Navigate to="/login" replace />} />
      <Route path="/activity" element={user && isAdmin ? <AdminLayout profile={profile}><ActivityPage /></AdminLayout> : user ? <NotAdmin /> : <Navigate to="/login" replace />} />
      <Route path="/notifications" element={user && isAdmin ? <AdminLayout profile={profile}><NotificationsPage /></AdminLayout> : user ? <NotAdmin /> : <Navigate to="/login" replace />} />
      <Route path="/settings" element={user && isAdmin ? <AdminLayout profile={profile}><SettingsPage /></AdminLayout> : user ? <NotAdmin /> : <Navigate to="/login" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </ToastProvider>
  )
}

function NotAdmin() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100">
      <div className="bg-white p-6 rounded-lg shadow text-center">
        <p className="text-red-600 font-medium">Access denied.</p>
        <p className="text-slate-600 mt-1">This app is for admin users only.</p>
        <button
          onClick={() => supabase.auth.signOut()}
          className="mt-4 px-4 py-2 bg-slate-200 rounded hover:bg-slate-300 text-slate-800"
        >
          Sign out
        </button>
      </div>
    </div>
  )
}

export default App
