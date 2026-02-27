import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../context/ToastContext'

const SETTING_KEYS = ['commission', 'gst', 'shipping', 'branding']

export default function SettingsPage() {
  const { showToast } = useToast()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [settings, setSettings] = useState({
    commission: { wholesaler_percent: 0, retailer_percent: 0 },
    gst: { default_rate: 3, jewelry_rate: 3 },
    shipping: { default_fee: 0, free_above: 0 },
    branding: { platform_name: 'JewelShift', support_email: '', support_phone: '' },
  })

  const load = useCallback(async () => {
    const { data } = await supabase.from('platform_settings').select('*')
    if (data) {
      const map = {}
      data.forEach((row) => { map[row.setting_key] = row.setting_value })
      setSettings((prev) => ({
        commission: map.commission || prev.commission,
        gst: map.gst || prev.gst,
        shipping: map.shipping || prev.shipping,
        branding: map.branding || prev.branding,
      }))
    }
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  async function handleSave(key) {
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase.from('platform_settings').upsert({
      setting_key: key,
      setting_value: settings[key],
      updated_at: new Date().toISOString(),
      updated_by: user?.id,
    }, { onConflict: 'setting_key' })
    if (error) {
      showToast('Error saving: ' + error.message, 'error')
    } else {
      const { logActivity } = await import('../lib/activityLog')
      logActivity(`Platform setting updated: ${key}`, 'settings', null, settings[key]).catch(() => {})
      showToast(`${key} settings saved`, 'success')
    }
    setSaving(false)
  }

  function updateSetting(key, field, value) {
    setSettings((prev) => ({
      ...prev,
      [key]: { ...prev[key], [field]: value },
    }))
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-7 w-40 bg-slate-200 animate-pulse rounded" />
        <div className="grid md:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white rounded-lg shadow border border-slate-200 p-6 space-y-4">
              <div className="h-5 w-24 bg-slate-200 animate-pulse rounded" />
              <div className="h-10 bg-slate-200 animate-pulse rounded-lg" />
              <div className="h-10 bg-slate-200 animate-pulse rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-slate-800">Platform settings</h2>
      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow border border-slate-200 p-6 space-y-4">
          <h3 className="font-medium text-slate-800">Commission</h3>
          <div className="space-y-3">
            <div>
              <label className="block text-sm text-slate-600 mb-1">Wholesaler commission (%)</label>
              <input type="number" step="0.1" min="0" max="100" value={settings.commission.wholesaler_percent} onChange={(e) => updateSetting('commission', 'wholesaler_percent', parseFloat(e.target.value) || 0)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-sm text-slate-600 mb-1">Retailer commission (%)</label>
              <input type="number" step="0.1" min="0" max="100" value={settings.commission.retailer_percent} onChange={(e) => updateSetting('commission', 'retailer_percent', parseFloat(e.target.value) || 0)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
          </div>
          <button type="button" onClick={() => handleSave('commission')} disabled={saving} className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 text-sm">Save commission</button>
        </div>

        <div className="bg-white rounded-lg shadow border border-slate-200 p-6 space-y-4">
          <h3 className="font-medium text-slate-800">GST / Taxes</h3>
          <div className="space-y-3">
            <div>
              <label className="block text-sm text-slate-600 mb-1">Default GST rate (%)</label>
              <input type="number" step="0.1" min="0" max="100" value={settings.gst.default_rate} onChange={(e) => updateSetting('gst', 'default_rate', parseFloat(e.target.value) || 0)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-sm text-slate-600 mb-1">Jewelry-specific GST (%)</label>
              <input type="number" step="0.1" min="0" max="100" value={settings.gst.jewelry_rate} onChange={(e) => updateSetting('gst', 'jewelry_rate', parseFloat(e.target.value) || 0)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
          </div>
          <button type="button" onClick={() => handleSave('gst')} disabled={saving} className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 text-sm">Save GST</button>
        </div>

        <div className="bg-white rounded-lg shadow border border-slate-200 p-6 space-y-4">
          <h3 className="font-medium text-slate-800">Shipping</h3>
          <div className="space-y-3">
            <div>
              <label className="block text-sm text-slate-600 mb-1">Default shipping fee (₹)</label>
              <input type="number" step="1" min="0" value={settings.shipping.default_fee} onChange={(e) => updateSetting('shipping', 'default_fee', parseFloat(e.target.value) || 0)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-sm text-slate-600 mb-1">Free shipping above (₹)</label>
              <input type="number" step="1" min="0" value={settings.shipping.free_above} onChange={(e) => updateSetting('shipping', 'free_above', parseFloat(e.target.value) || 0)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
          </div>
          <button type="button" onClick={() => handleSave('shipping')} disabled={saving} className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 text-sm">Save shipping</button>
        </div>

        <div className="bg-white rounded-lg shadow border border-slate-200 p-6 space-y-4">
          <h3 className="font-medium text-slate-800">Branding</h3>
          <div className="space-y-3">
            <div>
              <label className="block text-sm text-slate-600 mb-1">Platform name</label>
              <input type="text" value={settings.branding.platform_name} onChange={(e) => updateSetting('branding', 'platform_name', e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-sm text-slate-600 mb-1">Support email</label>
              <input type="email" value={settings.branding.support_email} onChange={(e) => updateSetting('branding', 'support_email', e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-sm text-slate-600 mb-1">Support phone</label>
              <input type="text" value={settings.branding.support_phone} onChange={(e) => updateSetting('branding', 'support_phone', e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
          </div>
          <button type="button" onClick={() => handleSave('branding')} disabled={saving} className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 text-sm">Save branding</button>
        </div>
      </div>
    </div>
  )
}
