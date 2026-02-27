import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'

export default function Settings({ profile: initialProfile }) {
  const [tab, setTab] = useState('profile')
  const [profile, setProfile] = useState(initialProfile)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [company, setCompany] = useState('')
  const [city, setCity] = useState('')
  const [gstNumber, setGstNumber] = useState('')
  const [panNumber, setPanNumber] = useState('')
  const [businessAddress, setBusinessAddress] = useState('')

  const [logoUrl, setLogoUrl] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [invoicePrefix, setInvoicePrefix] = useState('INV-')
  const [invoiceStartNumber, setInvoiceStartNumber] = useState(1)
  const [invoiceFooter, setInvoiceFooter] = useState('')
  const [bankName, setBankName] = useState('')
  const [bankAccountNumber, setBankAccountNumber] = useState('')
  const [bankIfsc, setBankIfsc] = useState('')
  const [upiId, setUpiId] = useState('')
  const [defaultGstRate, setDefaultGstRate] = useState(3)
  const [priceLockMinutes, setPriceLockMinutes] = useState(10)

  const [notifyNewOrder, setNotifyNewOrder] = useState(true)
  const [notifyPaymentReceived, setNotifyPaymentReceived] = useState(true)
  const [notifyLowStock, setNotifyLowStock] = useState(true)

  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)

  function showToast(msg) { setToast(msg); setTimeout(() => setToast(null), 3000) }

  const loadProfile = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    const { data } = await supabase.from('profiles').select('*').eq('id', user.id).single()
    if (data) {
      setProfile(data)
      setName(data.name || '')
      setPhone(data.phone || '')
      setCompany(data.company || '')
      setCity(data.city || '')
      setGstNumber(data.gst_number || '')
      setPanNumber(data.pan_number || '')
      setBusinessAddress(data.business_address || '')
      setLogoUrl(data.logo_url || '')
      setAvatarUrl(data.avatar_url || '')
      setInvoicePrefix(data.invoice_prefix || 'INV-')
      setInvoiceStartNumber(data.invoice_start_number || 1)
      setInvoiceFooter(data.invoice_footer || '')
      setBankName(data.bank_name || '')
      setBankAccountNumber(data.bank_account_number || '')
      setBankIfsc(data.bank_ifsc || '')
      setUpiId(data.upi_id || '')
      setDefaultGstRate(data.default_gst_rate ?? 3)
      setPriceLockMinutes(data.price_lock_minutes ?? 10)
      setNotifyNewOrder(data.notify_new_order !== false)
      setNotifyPaymentReceived(data.notify_payment_received !== false)
      setNotifyLowStock(data.notify_low_stock !== false)
    }
  }, [])

  useEffect(() => {
    if (initialProfile) {
      setProfile(initialProfile)
      setName(initialProfile.name || '')
      setPhone(initialProfile.phone || '')
      setCompany(initialProfile.company || '')
      setCity(initialProfile.city || '')
      setGstNumber(initialProfile.gst_number || '')
      setPanNumber(initialProfile.pan_number || '')
      setBusinessAddress(initialProfile.business_address || '')
      setLogoUrl(initialProfile.logo_url || '')
      setAvatarUrl(initialProfile.avatar_url || '')
      setInvoicePrefix(initialProfile.invoice_prefix || 'INV-')
      setInvoiceStartNumber(initialProfile.invoice_start_number || 1)
      setInvoiceFooter(initialProfile.invoice_footer || '')
      setBankName(initialProfile.bank_name || '')
      setBankAccountNumber(initialProfile.bank_account_number || '')
      setBankIfsc(initialProfile.bank_ifsc || '')
      setUpiId(initialProfile.upi_id || '')
      setDefaultGstRate(initialProfile.default_gst_rate ?? 3)
      setPriceLockMinutes(initialProfile.price_lock_minutes ?? 10)
      setNotifyNewOrder(initialProfile.notify_new_order !== false)
      setNotifyPaymentReceived(initialProfile.notify_payment_received !== false)
      setNotifyLowStock(initialProfile.notify_low_stock !== false)
    } else {
      loadProfile()
    }
  }, [initialProfile, loadProfile])

  async function saveProfile() {
    setSaving(true)
    await supabase.from('profiles').update({
      name: name.trim() || null,
      phone: phone.trim() || null,
      city: city.trim() || null,
      avatar_url: avatarUrl || null,
    }).eq('id', profile.id)
    setSaving(false)
    showToast('Profile saved')
  }

  async function saveBusiness() {
    setSaving(true)
    await supabase.from('profiles').update({
      company: company.trim() || null,
      gst_number: gstNumber.trim() || null,
      pan_number: panNumber.trim() || null,
      business_address: businessAddress.trim() || null,
      logo_url: logoUrl || null,
    }).eq('id', profile.id)
    setSaving(false)
    showToast('Business info saved')
  }

  async function saveInvoice() {
    setSaving(true)
    await supabase.from('profiles').update({
      invoice_prefix: invoicePrefix.trim() || 'INV-',
      invoice_start_number: Number(invoiceStartNumber) || 1,
      invoice_footer: invoiceFooter.trim() || null,
    }).eq('id', profile.id)
    setSaving(false)
    showToast('Invoice settings saved')
  }

  async function savePayment() {
    setSaving(true)
    await supabase.from('profiles').update({
      bank_name: bankName.trim() || null,
      bank_account_number: bankAccountNumber.trim() || null,
      bank_ifsc: bankIfsc.trim() || null,
      upi_id: upiId.trim() || null,
      default_gst_rate: Number(defaultGstRate) || 3,
      price_lock_minutes: Math.max(1, Math.min(60, Number(priceLockMinutes) || 10)),
    }).eq('id', profile.id)
    setSaving(false)
    showToast('Payment settings saved')
  }

  async function saveNotifications() {
    setSaving(true)
    await supabase.from('profiles').update({
      notify_new_order: notifyNewOrder,
      notify_payment_received: notifyPaymentReceived,
      notify_low_stock: notifyLowStock,
    }).eq('id', profile.id)
    setSaving(false)
    showToast('Notification preferences saved')
  }

  async function uploadImage(file, type) {
    if (!file) return
    const setter = type === 'logo' ? setUploadingLogo : setUploadingAvatar
    setter(true)
    const ext = file.name.split('.').pop()
    const path = `${profile.id}/${type}-${Date.now()}.${ext}`
    const { error } = await supabase.storage.from('business-assets').upload(path, file, { upsert: true })
    if (error) {
      showToast('Upload failed')
      setter(false)
      return
    }
    const { data: urlData } = supabase.storage.from('business-assets').getPublicUrl(path)
    if (type === 'logo') setLogoUrl(urlData.publicUrl)
    else setAvatarUrl(urlData.publicUrl)
    setter(false)
    showToast(`${type === 'logo' ? 'Logo' : 'Avatar'} uploaded`)
  }

  const tabs = [
    { key: 'profile', label: 'Profile', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
    { key: 'business', label: 'Business', icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4' },
    { key: 'invoice', label: 'Invoice', icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
    { key: 'payment', label: 'Payment', icon: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z' },
    { key: 'notifications', label: 'Notifications', icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9' },
    { key: 'security', label: 'Security', icon: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z' },
  ]

  return (
    <div className="space-y-6">
      {toast && <div className="fixed top-4 right-4 z-50 bg-navy-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium">{toast}</div>}

      <div>
        <h1 className="text-2xl font-display font-bold text-navy-900">Settings</h1>
        <p className="text-sm text-gray-500 mt-0.5">Manage your account, business, and preferences</p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <div className="md:w-52 flex md:flex-col gap-1 overflow-x-auto pb-2 md:pb-0">
          {tabs.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)} className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${tab === t.key ? 'bg-gold-500 text-navy-900 shadow-lg shadow-gold-400/20' : 'text-gray-500 hover:bg-gray-100 hover:text-gray-700'}`}>
              <svg className="w-[18px] h-[18px] flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d={t.icon} /></svg>
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 bg-white rounded-2xl border border-gray-100 p-6">
          {tab === 'profile' && (
            <div>
              <h2 className="text-lg font-semibold text-navy-900 mb-5">Profile Information</h2>
              <div className="flex items-center gap-5 mb-6">
                <div className="relative">
                  <div className="w-20 h-20 rounded-full bg-gradient-to-br from-navy-800 to-navy-900 flex items-center justify-center border-4 border-gold-400/30 overflow-hidden">
                    <img src={avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${profile?.email}`} alt="" className="w-full h-full object-cover" />
                  </div>
                  <label className="absolute -bottom-1 -right-1 w-7 h-7 bg-gold-500 rounded-full flex items-center justify-center cursor-pointer shadow hover:bg-gold-400">
                    <svg className="w-4 h-4 text-navy-900" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                    <input type="file" accept="image/*" className="hidden" onChange={e => uploadImage(e.target.files?.[0], 'avatar')} disabled={uploadingAvatar} />
                  </label>
                </div>
                <div>
                  <p className="font-semibold text-navy-900">{profile?.email}</p>
                  <p className="text-xs text-gray-500 capitalize">{profile?.role} Account</p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field label="Full Name" value={name} onChange={setName} placeholder="Your name" />
                <Field label="Email" value={profile?.email || ''} disabled />
                <Field label="Phone" value={phone} onChange={setPhone} placeholder="+91 98765 43210" />
                <Field label="City" value={city} onChange={setCity} placeholder="e.g. Mumbai" />
              </div>
              <SaveBtn onClick={saveProfile} saving={saving} />
            </div>
          )}

          {tab === 'business' && (
            <div>
              <h2 className="text-lg font-semibold text-navy-900 mb-5">Business Details</h2>
              <div className="flex items-center gap-5 mb-6">
                <div className="relative">
                  <div className="w-24 h-24 rounded-xl bg-cream-100 border-2 border-dashed border-gray-300 flex items-center justify-center overflow-hidden">
                    {logoUrl ? (
                      <img src={logoUrl} alt="Logo" className="w-full h-full object-contain" />
                    ) : (
                      <span className="text-xs text-gray-400 text-center px-2">Business Logo</span>
                    )}
                  </div>
                  <label className="absolute -bottom-2 -right-2 px-2 py-1 bg-gold-500 rounded-lg text-[10px] font-semibold text-navy-900 cursor-pointer shadow hover:bg-gold-400">
                    {uploadingLogo ? '...' : 'Upload'}
                    <input type="file" accept="image/*" className="hidden" onChange={e => uploadImage(e.target.files?.[0], 'logo')} disabled={uploadingLogo} />
                  </label>
                </div>
                <p className="text-xs text-gray-500 max-w-xs">Your logo appears on invoices and in your store profile. Recommended: square PNG, 512×512px.</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field label="Business Name" value={company} onChange={setCompany} placeholder="Your business name" />
                <Field label="GST Number" value={gstNumber} onChange={setGstNumber} placeholder="22AAAAA0000A1Z5" />
                <Field label="PAN Number" value={panNumber} onChange={setPanNumber} placeholder="AAAAA1234A" />
                <Field label="Business Type" value="Wholesaler" disabled />
                <div className="md:col-span-2">
                  <label className="text-xs font-medium text-gray-700 block mb-1.5">Business Address</label>
                  <textarea value={businessAddress} onChange={e => setBusinessAddress(e.target.value)} placeholder="Full business address..." rows={3} className="w-full px-4 py-2.5 bg-cream-100/50 border border-gray-200 rounded-xl text-sm resize-none focus:ring-2 focus:ring-gold-400" />
                </div>
              </div>
              <SaveBtn onClick={saveBusiness} saving={saving} />
            </div>
          )}

          {tab === 'invoice' && (
            <div>
              <h2 className="text-lg font-semibold text-navy-900 mb-5">Invoice Settings</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field label="Invoice Prefix" value={invoicePrefix} onChange={setInvoicePrefix} placeholder="INV-" />
                <Field label="Starting Number" type="number" value={invoiceStartNumber} onChange={v => setInvoiceStartNumber(Number(v))} placeholder="1" />
                <div className="md:col-span-2">
                  <label className="text-xs font-medium text-gray-700 block mb-1.5">Invoice Footer / Terms</label>
                  <textarea value={invoiceFooter} onChange={e => setInvoiceFooter(e.target.value)} placeholder="e.g. Payment terms, return policy, thank you note..." rows={3} className="w-full px-4 py-2.5 bg-cream-100/50 border border-gray-200 rounded-xl text-sm resize-none focus:ring-2 focus:ring-gold-400" />
                </div>
              </div>
              <div className="mt-4 p-4 bg-cream-100 rounded-xl">
                <p className="text-xs text-gray-500">Preview: <span className="font-mono font-semibold text-navy-900">{invoicePrefix}{String(invoiceStartNumber).padStart(4, '0')}</span></p>
              </div>
              <SaveBtn onClick={saveInvoice} saving={saving} />
            </div>
          )}

          {tab === 'payment' && (
            <div>
              <h2 className="text-lg font-semibold text-navy-900 mb-5">Payment & Tax Settings</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field label="Bank Name" value={bankName} onChange={setBankName} placeholder="e.g. HDFC Bank" />
                <Field label="Account Number" value={bankAccountNumber} onChange={setBankAccountNumber} placeholder="1234567890" />
                <Field label="IFSC Code" value={bankIfsc} onChange={setBankIfsc} placeholder="HDFC0001234" />
                <Field label="UPI ID" value={upiId} onChange={setUpiId} placeholder="yourname@upi" />
                <Field label="Default GST Rate (%)" type="number" value={defaultGstRate} onChange={v => setDefaultGstRate(Number(v))} placeholder="3" />
                <Field label="Price lock (minutes)" type="number" value={priceLockMinutes} onChange={v => setPriceLockMinutes(Number(v))} placeholder="10" />
              </div>
              <p className="text-xs text-gray-400 mt-3">Bank details will appear on invoices. Price lock is how long the product price stays fixed for retailers at checkout (1–60 min).</p>
              <SaveBtn onClick={savePayment} saving={saving} />
            </div>
          )}

          {tab === 'notifications' && (
            <div>
              <h2 className="text-lg font-semibold text-navy-900 mb-5">Notification Preferences</h2>
              <div className="space-y-4">
                <Toggle label="New Order Alerts" description="Get notified when a new order is placed" value={notifyNewOrder} onChange={setNotifyNewOrder} />
                <Toggle label="Payment Received" description="Get notified when a payment is recorded" value={notifyPaymentReceived} onChange={setNotifyPaymentReceived} />
                <Toggle label="Low Stock Alerts" description="Get notified when products fall below threshold" value={notifyLowStock} onChange={setNotifyLowStock} />
              </div>
              <SaveBtn onClick={saveNotifications} saving={saving} />
            </div>
          )}

          {tab === 'security' && (
            <div>
              <h2 className="text-lg font-semibold text-navy-900 mb-5">Security Settings</h2>
              <div className="bg-cream-100/50 rounded-xl p-5">
                <h3 className="font-medium text-navy-900 text-sm mb-3">Change Password</h3>
                <p className="text-xs text-gray-500 mb-3">We'll send a password reset link to your email.</p>
                <button type="button" onClick={() => { supabase.auth.resetPasswordForEmail(profile?.email); showToast('Reset email sent') }} className="px-5 py-2.5 bg-navy-900 text-white rounded-xl text-sm font-medium hover:bg-navy-800 transition-colors">Send password reset email</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function Field({ label, value, onChange, placeholder, disabled, type = 'text' }) {
  return (
    <div>
      <label className="text-xs font-medium text-gray-700 block mb-1.5">{label}</label>
      <input type={type} value={value} onChange={e => onChange?.(e.target.value)} placeholder={placeholder} disabled={disabled} className={`w-full px-4 py-2.5 bg-cream-100/50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-gold-400 ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`} />
    </div>
  )
}

function Toggle({ label, description, value, onChange }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-gray-50 last:border-0">
      <div>
        <p className="text-sm font-medium text-navy-900">{label}</p>
        <p className="text-xs text-gray-500">{description}</p>
      </div>
      <button type="button" onClick={() => onChange(!value)} className={`relative w-11 h-6 rounded-full transition-colors ${value ? 'bg-gold-500' : 'bg-gray-300'}`}>
        <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${value ? 'left-5' : 'left-0.5'}`} />
      </button>
    </div>
  )
}

function SaveBtn({ onClick, saving }) {
  return (
    <div className="mt-6">
      <button onClick={onClick} disabled={saving} className="px-6 py-2.5 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 rounded-xl text-sm font-semibold hover:shadow-lg transition-all disabled:opacity-50">{saving ? 'Saving...' : 'Save Changes'}</button>
    </div>
  )
}
