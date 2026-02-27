import { supabase } from '../lib/supabase'

export default function StorePending({ storeProfile, onChangeStore }) {
  const storeName = storeProfile?.company || storeProfile?.name || 'the store'
  const storeInitial = (storeProfile?.company || storeProfile?.name || 'J')[0].toUpperCase()

  return (
    <div className="min-h-screen bg-gradient-to-br from-navy-900 via-navy-800 to-navy-900 flex flex-col items-center justify-center p-6">

      {/* Store identity */}
      <div className="text-center mb-6">
        {storeProfile?.logo_url || storeProfile?.avatar_url ? (
          <img src={storeProfile.logo_url || storeProfile.avatar_url} alt="" className="w-16 h-16 rounded-2xl object-cover mx-auto border-2 border-gold-400/40 mb-3" />
        ) : (
          <div className="w-16 h-16 bg-gradient-to-br from-gold-400 to-gold-500 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-lg">
            <span className="text-navy-900 font-display font-bold text-2xl">{storeInitial}</span>
          </div>
        )}
        <p className="text-gold-300 text-sm font-medium">{storeName}</p>
      </div>

      <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-7 text-center">
        {/* Animated clock */}
        <div className="w-16 h-16 mx-auto mb-4 bg-amber-50 rounded-full flex items-center justify-center">
          <svg className="w-8 h-8 text-amber-500 animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>

        <h1 className="text-xl font-display font-bold text-navy-900 mb-2">Request Sent!</h1>
        <p className="text-gray-600 text-sm mb-5">
          Your request to join <span className="font-semibold text-navy-900">{storeName}</span> has been submitted.
          The store owner will review it shortly.
        </p>

        {/* Steps */}
        <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 mb-5 text-left space-y-2">
          {[
            'Store owner reviews your request',
            'You get an email once approved',
            'This page updates automatically',
          ].map((step, i) => (
            <div key={i} className="flex items-start gap-2.5">
              <div className="w-5 h-5 rounded-full bg-amber-200 text-amber-700 flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">
                {i + 1}
              </div>
              <p className="text-sm text-amber-900">{step}</p>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-center gap-2 text-xs text-gray-400 mb-5">
          <div className="w-2 h-2 bg-amber-400 rounded-full animate-pulse" />
          Waiting for approval...
        </div>

        <div className="flex gap-2">
          <button
            onClick={onChangeStore}
            className="flex-1 py-2.5 border border-gray-200 text-gray-600 rounded-xl text-sm hover:bg-gray-50"
          >
            Other Store
          </button>
          <button
            onClick={() => supabase.auth.signOut()}
            className="flex-1 py-2.5 border border-gray-200 text-gray-600 rounded-xl text-sm hover:bg-gray-50"
          >
            Sign Out
          </button>
        </div>
      </div>

      <p className="text-xs text-gray-500 mt-4">Powered by JewelShift</p>
    </div>
  )
}
