import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../context/ToastContext'

export default function StoreSettings({ profile, onProfileUpdate }) {
  const { toast } = useToast()
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    business_name: '',
    store_description: '',
    store_contact_phone: '',
    store_contact_email: '',
    store_address: '',
    gstin: '',
    upi_id: '',
    bank_name: '',
    bank_account_number: '',
    bank_ifsc: '',
  })

  useEffect(() => {
    if (profile) {
      setForm({
        business_name: profile.business_name || '',
        store_description: profile.store_description || '',
        store_contact_phone: profile.store_contact_phone || profile.phone || '',
        store_contact_email: profile.store_contact_email || profile.email || '',
        store_address: profile.store_address || profile.address || '',
        gstin: profile.gstin || '',
        upi_id: profile.upi_id || '',
        bank_name: profile.bank_name || '',
        bank_account_number: profile.bank_account_number || '',
        bank_ifsc: profile.bank_ifsc || '',
      })
    }
  }, [profile])

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)

    const { error } = await supabase
      .from('profiles')
      .update({
        business_name: form.business_name.trim() || null,
        store_description: form.store_description.trim() || null,
        store_contact_phone: form.store_contact_phone.trim() || null,
        store_contact_email: form.store_contact_email.trim() || null,
        store_address: form.store_address.trim() || null,
        gstin: form.gstin.trim() || null,
        upi_id: form.upi_id.trim() || null,
        bank_name: form.bank_name.trim() || null,
        bank_account_number: form.bank_account_number.trim() || null,
        bank_ifsc: form.bank_ifsc.trim() || null,
      })
      .eq('id', profile.id)

    setSaving(false)
    if (error) {
      toast.error(error.message)
    } else {
      toast.success('Settings saved')
      onProfileUpdate?.()
    }
  }

  async function handleLogoUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return

    const ext = file.name.split('.').pop()
    const path = `${profile.id}/store-logo.${ext}`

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
      .update({ logo_url: publicUrl })
      .eq('id', profile.id)

    if (error) {
      toast.error(error.message)
    } else {
      toast.success('Logo uploaded')
      onProfileUpdate?.()
    }
  }

  async function handleBannerUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return

    const ext = file.name.split('.').pop()
    const path = `${profile.id}/store-banner.${ext}`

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
      .update({ store_banner_url: publicUrl })
      .eq('id', profile.id)

    if (error) {
      toast.error(error.message)
    } else {
      toast.success('Banner uploaded')
      onProfileUpdate?.()
    }
  }

  return (
    <div className="p-4 pb-8">
      <h1 className="text-xl font-bold text-navy-900 mb-4">Store Settings</h1>

      <form onSubmit={handleSave} className="space-y-4">
        <div className="bg-white rounded-xl shadow-sm p-4">
          <h2 className="font-semibold text-navy-900 mb-3">Store Branding</h2>
          
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm text-gray-600 mb-2">Store Logo</label>
              <div className="flex items-center gap-3">
                {profile?.logo_url ? (
                  <img src={profile.logo_url} alt="Logo" className="w-16 h-16 object-cover rounded-lg" />
                ) : (
                  <div className="w-16 h-16 bg-gray-100 rounded-lg flex items-center justify-center text-gray-400">
                    <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </div>
                )}
                <label className="px-3 py-1.5 text-sm bg-gray-100 text-gray-700 rounded-lg cursor-pointer hover:bg-gray-200">
                  Upload
                  <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                </label>
              </div>
            </div>
            <div>
              <label className="block text-sm text-gray-600 mb-2">Store Banner</label>
              <div className="flex items-center gap-3">
                {profile?.store_banner_url ? (
                  <img src={profile.store_banner_url} alt="Banner" className="w-24 h-12 object-cover rounded-lg" />
                ) : (
                  <div className="w-24 h-12 bg-gray-100 rounded-lg flex items-center justify-center text-gray-400">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </div>
                )}
                <label className="px-3 py-1.5 text-sm bg-gray-100 text-gray-700 rounded-lg cursor-pointer hover:bg-gray-200">
                  Upload
                  <input type="file" accept="image/*" className="hidden" onChange={handleBannerUpload} />
                </label>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Store Name</label>
            <input
              type="text"
              value={form.business_name}
              onChange={e => setForm(f => ({ ...f, business_name: e.target.value }))}
              placeholder="Your store name"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
            />
          </div>

          <div className="mt-3">
            <label className="block text-sm font-medium text-gray-700 mb-1">Store Description</label>
            <textarea
              rows={3}
              value={form.store_description}
              onChange={e => setForm(f => ({ ...f, store_description: e.target.value }))}
              placeholder="Tell customers about your store..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
            />
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-4">
          <h2 className="font-semibold text-navy-900 mb-3">Contact Information</h2>
          
          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Contact Phone</label>
              <input
                type="tel"
                value={form.store_contact_phone}
                onChange={e => setForm(f => ({ ...f, store_contact_phone: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Contact Email</label>
              <input
                type="email"
                value={form.store_contact_email}
                onChange={e => setForm(f => ({ ...f, store_contact_email: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Store Address</label>
              <textarea
                rows={2}
                value={form.store_address}
                onChange={e => setForm(f => ({ ...f, store_address: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-4">
          <h2 className="font-semibold text-navy-900 mb-3">Business Details</h2>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">GSTIN</label>
            <input
              type="text"
              value={form.gstin}
              onChange={e => setForm(f => ({ ...f, gstin: e.target.value }))}
              placeholder="22AAAAA0000A1Z5"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
            />
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-4">
          <h2 className="font-semibold text-navy-900 mb-3">Payment Details</h2>
          <p className="text-xs text-gray-500 mb-3">Shown on invoices for customers</p>
          
          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">UPI ID</label>
              <input
                type="text"
                value={form.upi_id}
                onChange={e => setForm(f => ({ ...f, upi_id: e.target.value }))}
                placeholder="yourstore@upi"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Bank Name</label>
              <input
                type="text"
                value={form.bank_name}
                onChange={e => setForm(f => ({ ...f, bank_name: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Account Number</label>
              <input
                type="text"
                value={form.bank_account_number}
                onChange={e => setForm(f => ({ ...f, bank_account_number: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">IFSC Code</label>
              <input
                type="text"
                value={form.bank_ifsc}
                onChange={e => setForm(f => ({ ...f, bank_ifsc: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-3 bg-gold-500 text-navy-900 font-semibold rounded-xl hover:bg-gold-400 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>
    </div>
  )
}
