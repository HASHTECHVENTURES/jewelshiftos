import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

export default function Login() {
  const [mode, setMode] = useState('login') // 'login' | 'signup'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  async function handleLogin(e) {
    e.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)
    if (!email?.trim()) {
      setError('Please enter your email.')
      setLoading(false)
      return
    }
    const { data, error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (err) {
      const msg = err.message || 'Login failed.'
      const hint = msg.toLowerCase().includes('invalid login credentials')
        ? ' Check email and password, and confirm your email if you just signed up.'
        : ''
      setError(msg + hint)
      setLoading(false)
      return
    }
    const { data: profile, error: profileErr } = await supabase.from('profiles').select('role').eq('id', data.user.id).single()
    if (profileErr || !profile) {
      await supabase.auth.signOut()
      setError(profileErr?.message || 'No profile found.')
      setLoading(false)
      return
    }
    if (profile.role !== 'wholesaler') {
      await supabase.auth.signOut()
      setError('This account cannot sign in here.')
      setLoading(false)
      return
    }
    navigate('/', { replace: true })
  }

  async function handleSignUp(e) {
    e.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)
    if (!email?.trim()) {
      setError('Please enter your email.')
      setLoading(false)
      return
    }
    if (!password || password.length < 6) {
      setError('Password must be at least 6 characters.')
      setLoading(false)
      return
    }
    if (!companyName?.trim()) {
      setError('Please enter the name of your business / company.')
      setLoading(false)
      return
    }
    const { data, error: err } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          role: 'wholesaler',
          name: name.trim() || null,
          company: companyName.trim(),
        },
      },
    })
    if (err) {
      setError(err.message || 'Sign up failed.')
      setLoading(false)
      return
    }
    if (data?.user?.identities?.length === 0) {
      setError('An account with this email already exists. Sign in instead.')
      setLoading(false)
      return
    }
    setSuccess('Account created! Check your email to confirm, or sign in now if already confirmed.')
    setPassword('')
    setLoading(false)
    if (data?.session) {
      navigate('/', { replace: true })
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-navy-900 via-navy-800 to-navy-900">
      <div className="bg-white p-10 rounded-2xl shadow-2xl w-full max-w-md mx-4">
        <div className="text-center mb-6">
          <div className="flex items-center justify-center gap-2 mb-2">
            <div className="w-10 h-10 bg-gradient-to-br from-gold-400 to-gold-500 rounded-lg flex items-center justify-center">
              <span className="text-navy-900 font-display font-bold text-lg">JS</span>
            </div>
            <h1 className="text-2xl font-display font-semibold text-navy-900">JEWELSHIFT</h1>
          </div>
          <p className="text-gray-500 mt-2">Wholesaler portal</p>
        </div>

        <div className="flex gap-2 mb-5 rounded-xl bg-gray-100 p-1">
          <button type="button" onClick={() => { setMode('login'); setError(''); setSuccess(''); }} className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${mode === 'login' ? 'bg-white text-navy-900 shadow' : 'text-gray-600'}`}>Sign In</button>
          <button type="button" onClick={() => { setMode('signup'); setError(''); setSuccess(''); }} className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${mode === 'signup' ? 'bg-white text-navy-900 shadow' : 'text-gray-600'}`}>Create Account</button>
        </div>

        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-navy-700 mb-2">Email</label>
              <input id="login-email" type="email" value={email} onChange={e => setEmail(e.target.value)} required className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-gold-400 focus:border-gold-400" placeholder="you@example.com" />
            </div>
            <div>
              <label className="block text-sm font-medium text-navy-700 mb-2">Password</label>
              <input id="login-password" type="password" value={password} onChange={e => setPassword(e.target.value)} required className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-gold-400 focus:border-gold-400" placeholder="••••••••" />
            </div>
            {error && <div className="p-3 bg-red-50 border border-red-200 rounded-lg"><p className="text-sm text-red-600">{error}</p></div>}
            <button id="login-submit" type="submit" disabled={loading} className="w-full py-3 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 font-semibold rounded-xl disabled:opacity-50"> {loading ? 'Signing in...' : 'Sign In'} </button>
          </form>
        ) : (
          <form onSubmit={handleSignUp} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-navy-700 mb-2">Name of your business / company</label>
              <input type="text" value={companyName} onChange={e => setCompanyName(e.target.value)} required className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-gold-400 focus:border-gold-400" placeholder="e.g. ABC Wholesale Jewellers" />
            </div>
            <div>
              <label className="block text-sm font-medium text-navy-700 mb-2">Your name (optional)</label>
              <input type="text" value={name} onChange={e => setName(e.target.value)} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-gold-400 focus:border-gold-400" placeholder="Contact person name" />
            </div>
            <div>
              <label className="block text-sm font-medium text-navy-700 mb-2">Email</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} required className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-gold-400 focus:border-gold-400" placeholder="you@company.com" />
            </div>
            <div>
              <label className="block text-sm font-medium text-navy-700 mb-2">Password (min 6 characters)</label>
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={6} className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-gold-400 focus:border-gold-400" placeholder="••••••••" />
            </div>
            {error && <div className="p-3 bg-red-50 border border-red-200 rounded-lg"><p className="text-sm text-red-600">{error}</p></div>}
            {success && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg"><p className="text-sm text-emerald-700">{success}</p></div>}
            <button type="submit" disabled={loading} className="w-full py-3 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 font-semibold rounded-xl disabled:opacity-50"> {loading ? 'Creating account...' : 'Create Account'} </button>
          </form>
        )}
      </div>
    </div>
  )
}
