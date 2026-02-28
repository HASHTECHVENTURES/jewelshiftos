import { useState } from 'react'
import { supabase } from '../lib/supabase'

export default function Login({ storeProfile, onChangeStore }) {
  const [mode, setMode] = useState('signup') // default to signup for new visitors
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [verifyEmail, setVerifyEmail] = useState(false) // show "check your email" screen

  const storeName = storeProfile?.company || storeProfile?.name
  const storeInitial = storeName?.[0]?.toUpperCase() || 'J'

  async function handleLogin(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    const { data, error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (err) {
      const msg = err.message || 'Sign in failed.'
      const hint = msg.toLowerCase().includes('invalid login credentials')
        ? ' Check email and password, and confirm your email if you just signed up.'
        : ''
      setError(msg + hint)
      setLoading(false)
      return
    }
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', data.user.id).maybeSingle()
    if (profile?.role !== 'customer') {
      await supabase.auth.signOut()
      setError('This account cannot sign in here.')
      setLoading(false)
      return
    }
    // App.jsx onAuthStateChange will fire and handle the rest
  }

  async function handleSignUp(e) {
    e.preventDefault()
    setError('')
    setLoading(true)

    if (!password || password.length < 6) {
      setError('Password must be at least 6 characters.')
      setLoading(false)
      return
    }

    const { data, error: err } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { role: 'customer', name: name.trim() || null } },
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

    if (data?.session) {
      // Email confirmation disabled — user is logged in immediately.
      // App.jsx onAuthStateChange fires → membership check runs → shows StorePending.
      setLoading(false)
      return
    }

    // Email confirmation required — show verify screen
    setLoading(false)
    setVerifyEmail(true)
  }

  // ── "Check your email" screen ──────────────────────────────────────────────
  if (verifyEmail) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-navy-900 via-navy-800 to-navy-900 flex flex-col items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-8 text-center">
          <div className="w-16 h-16 mx-auto mb-4 bg-blue-50 rounded-full flex items-center justify-center">
            <svg className="w-8 h-8 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <h2 className="text-xl font-display font-bold text-navy-900 mb-2">Verify your email</h2>
          <p className="text-gray-600 text-sm mb-2">
            We sent a confirmation link to
          </p>
          <p className="font-semibold text-navy-900 mb-4 break-all">{email}</p>
          <p className="text-sm text-gray-500 mb-6">
            Click the link in the email to activate your account, then come back and sign in to request access to <span className="font-medium text-navy-900">{storeName || 'the store'}</span>.
          </p>
          <button
            onClick={() => { setVerifyEmail(false); setMode('login') }}
            className="w-full py-3 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 font-semibold rounded-xl"
          >
            Go to Sign In
          </button>
        </div>
      </div>
    )
  }

  // ── Main login/signup card ──────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gradient-to-br from-navy-900 via-navy-800 to-navy-900 flex flex-col">
      {/* Store banner */}
      <div className="flex-shrink-0 pt-10 pb-6 px-6 text-center">
        <div className="flex justify-center mb-3">
          {storeProfile?.logo_url || storeProfile?.avatar_url ? (
            <img
              src={storeProfile.logo_url || storeProfile.avatar_url}
              alt={storeName}
              className="w-20 h-20 rounded-2xl object-cover border-2 border-gold-400/50 shadow-xl"
            />
          ) : (
            <div className="w-20 h-20 bg-gradient-to-br from-gold-400 to-gold-500 rounded-2xl flex items-center justify-center shadow-xl border-2 border-gold-300/30">
              <span className="text-navy-900 font-display font-bold text-3xl">{storeInitial}</span>
            </div>
          )}
        </div>
        {storeName ? (
          <>
            <h1 className="text-2xl font-display font-bold text-white">{storeName}</h1>
            {storeProfile?.city && <p className="text-gold-300 text-sm mt-0.5">{storeProfile.city}</p>}
            <p className="text-gray-400 text-xs mt-2">
              {mode === 'signup' ? 'Create an account to request access' : 'Sign in to your account'}
            </p>
          </>
        ) : (
          <h1 className="text-2xl font-display font-bold text-white">JewelShift</h1>
        )}
        {onChangeStore && (
          <button
            type="button"
            onClick={onChangeStore}
            className="mt-3 text-xs text-gold-400 hover:text-gold-300 underline"
          >
            Choose a different store
          </button>
        )}
      </div>

      {/* Card */}
      <div className="flex-1 flex flex-col">
        <div className="bg-white rounded-t-3xl flex-1 p-6 shadow-2xl">
          {/* Tabs */}
          <div className="flex gap-2 mb-6 bg-gray-100 rounded-xl p-1">
            <button
              type="button"
              onClick={() => { setMode('signup'); setError('') }}
              className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all ${mode === 'signup' ? 'bg-white text-navy-900 shadow' : 'text-gray-500'}`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => { setMode('login'); setError('') }}
              className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all ${mode === 'login' ? 'bg-white text-navy-900 shadow' : 'text-gray-500'}`}
            >
              Sign In
            </button>
          </div>

          {mode === 'signup' ? (
            <form onSubmit={handleSignUp} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-navy-700 mb-1.5">Full Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Your name"
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-gold-400 focus:border-gold-400 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-700 mb-1.5">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                  placeholder="you@example.com"
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-gold-400 focus:border-gold-400 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-700 mb-1.5">Password <span className="text-gray-400 font-normal">(min 6 characters)</span></label>
                <input
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  minLength={6}
                  placeholder="••••••••"
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-gold-400 focus:border-gold-400 text-sm"
                />
              </div>
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-sm text-red-600">{error}</p>
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 font-bold rounded-xl disabled:opacity-50 text-sm shadow-md"
              >
                {loading ? 'Creating account...' : `Create Account & Request Access`}
              </button>
              <p className="text-xs text-gray-400 text-center">
                By creating an account, you are requesting to join{' '}
                <span className="text-navy-700 font-medium">{storeName || 'this store'}</span>.
                The store owner will approve your request.
              </p>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-navy-700 mb-1.5">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                  placeholder="you@example.com"
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-gold-400 focus:border-gold-400 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-700 mb-1.5">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  placeholder="••••••••"
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-gold-400 focus:border-gold-400 text-sm"
                />
              </div>
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-sm text-red-600">{error}</p>
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 font-bold rounded-xl disabled:opacity-50 text-sm shadow-md"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
