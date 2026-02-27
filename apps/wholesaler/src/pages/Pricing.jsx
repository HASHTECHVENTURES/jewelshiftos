import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'

const CATEGORIES = ['Ring', 'Earrings', 'Necklace', 'Bracelet', 'Pendant', 'Bangle', 'Chain', 'Other']
const KARATS = [
  { label: '24K', purity: 99.9, multiplier: 1.0 },
  { label: '22K', purity: 91.6, multiplier: 0.916 },
  { label: '18K', purity: 75.0, multiplier: 0.75 },
  { label: '14K', purity: 58.3, multiplier: 0.583 },
]

const defaultRules = CATEGORIES.map(cat => ({ category: cat, margin_pct: 12, making_charge: 1000, tier_silver_discount: 0, tier_gold_discount: 2, tier_platinum_discount: 5 }))

export default function Pricing() {
  const [goldRate, setGoldRate] = useState(null)
  const [rules, setRules] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)
  const [previewCategory, setPreviewCategory] = useState('Ring')
  const [previewKarat, setPreviewKarat] = useState('22K')
  const [previewWeight, setPreviewWeight] = useState(5)

  function showToast(msg) { setToast(msg); setTimeout(() => setToast(null), 3000) }

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    const [rateRes, rulesRes] = await Promise.all([
      supabase.from('gold_rate').select('*').order('updated_at', { ascending: false }).limit(1).single(),
      supabase.from('wholesaler_pricing_rules').select('*').eq('wholesaler_id', user.id).order('category'),
    ])
    setGoldRate(rateRes.data)
    const r = rulesRes.data ?? []
    if (r.length === 0) {
      setRules(defaultRules.map(d => ({ ...d, id: null })))
    } else {
      setRules(CATEGORIES.map(cat => {
        const existing = r.find(x => x.category === cat)
        return existing
          ? { id: existing.id, category: cat, margin_pct: existing.margin_pct ?? 12, making_charge: existing.making_charge ?? 1000, tier_silver_discount: existing.tier_silver_discount ?? 0, tier_gold_discount: existing.tier_gold_discount ?? 2, tier_platinum_discount: existing.tier_platinum_discount ?? 5 }
          : { ...defaultRules.find(d => d.category === cat), id: null }
      }))
    }
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  // Realtime: refresh gold rate when platform rate updates
  useEffect(() => {
    const channel = supabase.channel('wholesaler-pricing-gold-live').on('postgres_changes', { event: '*', schema: 'public', table: 'gold_rate' }, () => load()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [load])

  async function saveRules() {
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    const toUpsert = rules.map(r => ({
      wholesaler_id: user.id,
      category: r.category,
      margin_pct: Number(r.margin_pct) || 0,
      making_charge: Number(r.making_charge) || 0,
      tier_silver_discount: Number(r.tier_silver_discount) || 0,
      tier_gold_discount: Number(r.tier_gold_discount) || 0,
      tier_platinum_discount: Number(r.tier_platinum_discount) || 0,
    }))
    for (const row of toUpsert) {
      await supabase.from('wholesaler_pricing_rules').upsert(row, { onConflict: 'wholesaler_id,category', ignoreDuplicates: false })
    }
    await load()
    setSaving(false)
    showToast('Pricing rules saved')
  }

  const baseRate = goldRate?.rate_per_gm ?? 7240

  function calcPrice(category, karat, weight, tier) {
    const rule = rules.find(r => r.category === category) || rules[0]
    const k = KARATS.find(k => k.label === karat) || KARATS[1]
    const goldValue = baseRate * k.multiplier * weight
    const margin = (Number(rule?.margin_pct) || 0) / 100
    const making = Number(rule?.making_charge) || 0
    const tierDiscount = Number(rule?.[`tier_${tier}_discount`]) || 0
    const priceBeforeDiscount = goldValue * (1 + margin) + making
    return Math.round(priceBeforeDiscount * (1 - tierDiscount / 100))
  }

  if (loading) return <div className="p-6 flex justify-center"><div className="w-10 h-10 border-4 border-gold-500 border-t-transparent rounded-full animate-spin" /></div>

  return (
    <div className="space-y-6">
      {toast && <div className="fixed top-4 right-4 z-50 bg-navy-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium">{toast}</div>}

      <div>
        <h1 className="text-2xl font-display font-bold text-navy-900">Pricing</h1>
        <p className="text-sm text-gray-500 mt-0.5">View gold rates and set default making charges. Product prices are set individually in Inventory.</p>
      </div>

      {/* Gold Rate Banner */}
      <div className="bg-gradient-to-r from-navy-900 to-navy-800 rounded-2xl p-6 text-white">
        <p className="text-gray-400 text-xs uppercase tracking-wider font-medium mb-1">Current Gold Spot Rate (24K)</p>
        <p className="text-4xl font-display font-bold text-gold-400">₹{Number(baseRate).toLocaleString('en-IN')}<span className="text-lg text-gray-400">/g</span></p>
        <p className="text-xs text-gray-500 mt-1">Last updated: {goldRate?.updated_at ? new Date(goldRate.updated_at).toLocaleString('en-IN') : '—'}</p>
        <p className="text-xs text-gray-500 mt-2">Gold rate is set at platform level. Your margins apply on top of this rate.</p>
      </div>

      {/* Karat-wise Pricing */}
      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        <div className="p-5 border-b border-gray-100">
          <h2 className="text-lg font-semibold text-navy-900">Karat-wise Base Rates</h2>
          <p className="text-xs text-gray-500 mt-0.5">Auto-calculated from 24K gold rate</p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 divide-x divide-y md:divide-y-0 divide-gray-100">
          {KARATS.map(k => {
            const rate = Math.round(baseRate * k.multiplier)
            return (
              <div key={k.label} className="p-5 text-center hover:bg-cream-100/30 transition-colors">
                <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-gradient-to-br from-gold-400 to-gold-500 flex items-center justify-center">
                  <span className="text-navy-900 font-bold text-sm">{k.label}</span>
                </div>
                <p className="text-xl font-bold text-navy-900">₹{rate.toLocaleString('en-IN')}</p>
                <p className="text-xs text-gray-500 mt-0.5">per gram</p>
                <p className="text-[10px] text-gray-400">{k.purity}% pure</p>
              </div>
            )
          })}
        </div>
      </div>

      {/* Price Preview Calculator */}
      <div className="bg-gradient-to-br from-cream-100 to-cream-200 rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-navy-900 mb-4 flex items-center gap-2">
          <svg className="w-5 h-5 text-gold-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" /></svg>
          Price Estimator
        </h3>
        <p className="text-xs text-gray-500 mb-3">Use this to estimate a price based on gold rate, weight, and your making charge. You can then set this as the selling price on a product.</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <label className="text-xs text-gray-500 block mb-1">Category</label>
            <select value={previewCategory} onChange={e => setPreviewCategory(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white">
              {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-500 block mb-1">Karat</label>
            <select value={previewKarat} onChange={e => setPreviewKarat(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white">
              {KARATS.map(k => <option key={k.label} value={k.label}>{k.label}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-500 block mb-1">Weight (g)</label>
            <input type="number" value={previewWeight} onChange={e => setPreviewWeight(Number(e.target.value) || 0)} min={0.1} step={0.1} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white" />
          </div>
          <div className="flex flex-col justify-end">
            <p className="text-xs text-gray-500 mb-1">Estimated Price</p>
            <p className="text-xl font-bold text-navy-900">₹{calcPrice(previewCategory, previewKarat, previewWeight, 'silver').toLocaleString('en-IN')}</p>
          </div>
        </div>
      </div>

      {/* Category Margins & Making Charges — reference only */}
      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        <div className="p-5 border-b border-gray-100">
          <h2 className="text-lg font-semibold text-navy-900">Default Category Settings</h2>
          <p className="text-xs text-gray-500 mt-0.5">These defaults auto-fill when you add new products. You can override the price on each product individually.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[500px]">
            <thead>
              <tr className="bg-cream-100/50">
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Category</th>
                <th className="text-center px-3 py-3 text-xs font-medium text-gray-500 uppercase">Default Making (₹)</th>
                <th className="text-center px-3 py-3 text-xs font-medium text-gray-500 uppercase">Margin %</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((r, i) => (
                <tr key={r.category} className="border-t border-gray-50 hover:bg-cream-100/20">
                  <td className="px-4 py-3 font-medium text-navy-900">{r.category}</td>
                  <td className="px-3 py-3 text-center">
                    <input type="number" min={0} value={r.making_charge} onChange={e => { const v = [...rules]; v[i] = { ...v[i], making_charge: e.target.value }; setRules(v) }} className="w-20 px-2 py-1.5 bg-cream-100/50 border border-gray-200 rounded-lg text-sm text-center focus:ring-2 focus:ring-gold-400" />
                  </td>
                  <td className="px-3 py-3 text-center">
                    <input type="number" min={0} max={100} value={r.margin_pct} onChange={e => { const v = [...rules]; v[i] = { ...v[i], margin_pct: e.target.value }; setRules(v) }} className="w-14 px-2 py-1.5 bg-cream-100/50 border border-gray-200 rounded-lg text-sm text-center focus:ring-2 focus:ring-gold-400" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="p-4 border-t border-gray-100 flex items-center justify-between">
          <p className="text-xs text-gray-400">These settings are used to suggest prices when adding products. The actual price is set per product.</p>
          <button onClick={saveRules} disabled={saving} className="px-6 py-2.5 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 rounded-xl text-sm font-semibold hover:shadow-lg transition-all disabled:opacity-50">{saving ? 'Saving...' : 'Save Defaults'}</button>
        </div>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-center">
        <p className="text-sm text-blue-800 font-medium">Product pricing is set individually on each product</p>
        <p className="text-xs text-blue-600 mt-1">Go to Inventory → Edit a product to set or change its selling price. The settings above are just defaults for reference.</p>
      </div>
    </div>
  )
}
