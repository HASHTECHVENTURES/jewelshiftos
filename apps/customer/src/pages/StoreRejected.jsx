import { supabase } from '../lib/supabase'

export default function StoreRejected({ storeProfile, retailerNote, onChangeStore }) {
  const storeName = storeProfile?.company || storeProfile?.name || 'the store'

  return (
    <div className="min-h-screen bg-cream-100 flex flex-col items-center justify-center p-6">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 w-full max-w-sm p-8 text-center">
        <div className="w-16 h-16 mx-auto mb-4 bg-red-50 rounded-full flex items-center justify-center">
          <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>

        <h1 className="text-xl font-display font-bold text-navy-900 mb-2">Request Not Approved</h1>
        <p className="text-gray-600 text-sm mb-4">
          Your request to join <span className="font-semibold text-navy-900">{storeName}</span> was not approved by the store owner.
        </p>

        {retailerNote && (
          <div className="bg-red-50 border border-red-100 rounded-xl p-4 mb-4 text-left">
            <p className="text-xs font-semibold text-red-600 uppercase tracking-wide mb-1">Message from store</p>
            <p className="text-sm text-red-700">{retailerNote}</p>
          </div>
        )}

        <p className="text-sm text-gray-500 mb-6">
          You can try joining a different store, or contact the store directly to ask them to approve your request.
        </p>

        <button
          onClick={onChangeStore}
          className="w-full py-3 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 font-semibold rounded-xl mb-3"
        >
          Choose Another Store
        </button>

        <button
          onClick={() => supabase.auth.signOut()}
          className="w-full py-2.5 border border-gray-200 text-gray-600 rounded-xl text-sm hover:bg-gray-50"
        >
          Sign Out
        </button>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <div className="w-7 h-7 bg-gradient-to-br from-gold-400 to-gold-500 rounded-lg flex items-center justify-center">
          <span className="text-navy-900 font-display font-bold text-xs">JS</span>
        </div>
        <span className="font-display font-bold text-navy-700 text-sm">JewelShift</span>
      </div>
    </div>
  )
}
