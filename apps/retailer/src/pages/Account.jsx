import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../context/ToastContext'

export default function Account({ profile, onProfileUpdate }) {
  const { toast } = useToast()
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    full_name: profile?.full_name || '',
    business_name: profile?.business_name || '',
    phone: profile?.phone || '',
    gstin: profile?.gstin || '',
    address: profile?.address || '',
  })

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: form.full_name.trim() || null,
        business_name: form.business_name.trim() || null,
        phone: form.phone.trim() || null,
        gstin: form.gstin.trim() || null,
        address: form.address.trim() || null,
      })
      .eq('id', profile.id)
    
    setSaving(false)
    if (error) {
      toast.error(error.message)
    } else {
      toast.success('Profile updated')
      setEditing(false)
      onProfileUpdate?.()
    }
  }

  async function handleAvatarUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    
    const ext = file.name.split('.').pop()
    const path = `${profile.id}/avatar.${ext}`
    
    const { error: uploadError } = await supabase.storage
      .from('business-assets')
      .upload(path, file, { upsert: true })
    
    if (uploadError) {
      toast.error('Upload failed: ' + uploadError.message)
      return
    }
    
    const { data: { publicUrl } } = supabase.storage
      .from('business-assets')
      .getPublicUrl(path)
    
    const { error } = await supabase
      .from('profiles')
      .update({ avatar_url: publicUrl })
      .eq('id', profile.id)
    
    if (error) {
      toast.error(error.message)
    } else {
      toast.success('Avatar updated')
      onProfileUpdate?.()
    }
  }

  const displayName = profile?.full_name || profile?.business_name || profile?.email || 'Retailer'
  const avatarLetter = displayName[0].toUpperCase()

  return (
    <div className="p-4 pb-8">
      <h1 className="text-xl font-display font-bold text-navy-900 mb-4">Account</h1>
      
      <div className="bg-white rounded-2xl border border-gray-100 p-6 mb-4">
        <div className="flex items-center gap-4 mb-6">
          <div className="relative">
            {profile?.avatar_url ? (
              <img src={profile.avatar_url} alt="" className="w-16 h-16 rounded-full object-cover" />
            ) : (
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-navy-800 to-navy-900 flex items-center justify-center text-gold-400 text-xl font-bold">
                {avatarLetter}
              </div>
            )}
            <label className="absolute -bottom-1 -right-1 w-7 h-7 bg-gold-500 rounded-full flex items-center justify-center cursor-pointer hover:bg-gold-400 transition-colors">
              <svg className="w-4 h-4 text-navy-900" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
            </label>
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-navy-900 truncate">{displayName}</p>
            <p className="text-sm text-gray-500 truncate">{profile?.email}</p>
            {profile?.business_name && profile?.full_name && (
              <p className="text-xs text-gray-400 truncate">{profile.business_name}</p>
            )}
          </div>
        </div>

        {!editing ? (
          <>
            <div className="space-y-3 mb-6">
              <div className="flex items-center justify-between py-2 border-b border-gray-100">
                <span className="text-sm text-gray-600">Phone</span>
                <span className="text-sm text-navy-900">{profile?.phone || '-'}</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-gray-100">
                <span className="text-sm text-gray-600">GSTIN</span>
                <span className="text-sm text-navy-900">{profile?.gstin || '-'}</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-gray-100">
                <span className="text-sm text-gray-600">Address</span>
                <span className="text-sm text-navy-900 text-right max-w-[60%] truncate">{profile?.address || '-'}</span>
              </div>
            </div>
            <button 
              onClick={() => {
                setForm({
                  full_name: profile?.full_name || '',
                  business_name: profile?.business_name || '',
                  phone: profile?.phone || '',
                  gstin: profile?.gstin || '',
                  address: profile?.address || '',
                })
                setEditing(true)
              }}
              className="w-full py-2.5 bg-gold-500 text-navy-900 rounded-xl text-sm font-semibold hover:bg-gold-400 mb-3"
            >
              Edit Profile
            </button>
          </>
        ) : (
          <form onSubmit={handleSave} className="space-y-4 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
              <input
                type="text"
                value={form.full_name}
                onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Business Name</label>
              <input
                type="text"
                value={form.business_name}
                onChange={e => setForm(f => ({ ...f, business_name: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
              <input
                type="tel"
                value={form.phone}
                onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">GSTIN</label>
              <input
                type="text"
                value={form.gstin}
                onChange={e => setForm(f => ({ ...f, gstin: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
              <textarea
                rows={2}
                value={form.address}
                onChange={e => setForm(f => ({ ...f, address: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
              />
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="flex-1 py-2.5 border border-gray-300 text-gray-700 rounded-xl text-sm font-medium hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 py-2.5 bg-gold-500 text-navy-900 rounded-xl text-sm font-semibold hover:bg-gold-400 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        )}

        <button 
          onClick={() => supabase.auth.signOut()} 
          className="w-full py-2.5 border border-gray-200 text-gray-600 rounded-xl text-sm font-medium hover:bg-gray-50"
        >
          Sign out
        </button>
      </div>

      <div className="text-center">
        <p className="text-xs text-gray-400">Role: {profile?.role || 'retailer'}</p>
      </div>
    </div>
  )
}
