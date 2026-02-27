import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../context/ToastContext'

export default function GoldSavings() {
  const { toast } = useToast()
  const [plans, setPlans] = useState([])
  const [enrollments, setEnrollments] = useState([])
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [activeTab, setActiveTab] = useState('plans')
  const [goldRate, setGoldRate] = useState(null)

  const [form, setForm] = useState({
    name: '',
    duration_months: 12,
    min_monthly_amount: 500,
    bonus_percent: 0,
    description: '',
    is_active: true,
  })

  const loadData = useCallback(async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()

    const [plansRes, enrollRes, txRes, rateRes] = await Promise.all([
      supabase.from('gold_savings_plans').select('*').eq('retailer_id', user.id).order('created_at', { ascending: false }),
      supabase.from('customer_gold_savings').select(`
        *,
        plan:gold_savings_plans(*),
        customer:profiles!customer_gold_savings_customer_id_fkey(id, full_name, email, phone)
      `).eq('retailer_id', user.id).order('created_at', { ascending: false }),
      supabase.from('gold_savings_transactions').select(`
        *,
        savings:customer_gold_savings(
          id,
          customer:profiles!customer_gold_savings_customer_id_fkey(id, full_name)
        )
      `).order('created_at', { ascending: false }).limit(100),
      supabase.from('gold_rate').select('*').order('effective_date', { ascending: false }).limit(1).maybeSingle(),
    ])

    if (plansRes.data) setPlans(plansRes.data)
    if (enrollRes.data) setEnrollments(enrollRes.data)
    
    const userTxs = txRes.data?.filter(tx => 
      enrollRes.data?.some(e => e.id === tx.customer_gold_savings_id)
    ) || []
    setTransactions(userTxs)
    
    if (rateRes.data) setGoldRate(rateRes.data)
    setLoading(false)
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    const channel = supabase.channel('retailer-gold-savings-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customer_gold_savings' }, () => loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gold_savings_transactions' }, () => loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gold_rate' }, () => loadData())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [loadData])

  function openNew() {
    setEditing(null)
    setForm({
      name: '',
      duration_months: 12,
      min_monthly_amount: 500,
      bonus_percent: 0,
      description: '',
      is_active: true,
    })
    setShowModal(true)
  }

  function openEdit(p) {
    setEditing(p)
    setForm({
      name: p.name || '',
      duration_months: p.duration_months || 12,
      min_monthly_amount: p.min_monthly_amount || 500,
      bonus_percent: p.bonus_percent || 0,
      description: p.description || '',
      is_active: p.is_active ?? true,
    })
    setShowModal(true)
  }

  async function handleSave(e) {
    e.preventDefault()
    if (!form.name.trim()) {
      toast.error('Plan name is required')
      return
    }
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    
    const minMonthly = parseFloat(form.min_monthly_amount)
    const payload = {
      name: form.name.trim(),
      duration_months: parseInt(form.duration_months),
      installment_amount: minMonthly, // required by DB (original column)
      min_monthly_amount: minMonthly,
      bonus_pct: parseFloat(form.bonus_percent) || 0, // required by DB (original column)
      bonus_percent: parseFloat(form.bonus_percent) || 0,
      description: form.description.trim() || null,
      is_active: form.is_active,
      retailer_id: user.id,
    }

    let error
    if (editing) {
      const res = await supabase.from('gold_savings_plans').update(payload).eq('id', editing.id)
      error = res.error
    } else {
      const res = await supabase.from('gold_savings_plans').insert([payload])
      error = res.error
    }

    setSaving(false)
    if (error) {
      toast.error(error.message)
    } else {
      toast.success(editing ? 'Plan updated' : 'Plan created')
      setShowModal(false)
      loadData()
    }
  }

  async function togglePlanActive(p) {
    const { error } = await supabase
      .from('gold_savings_plans')
      .update({ is_active: !p.is_active })
      .eq('id', p.id)
    if (error) toast.error(error.message)
    else {
      toast.success(p.is_active ? 'Plan deactivated' : 'Plan activated')
      loadData()
    }
  }

  async function handleDelete(id) {
    if (!confirm('Delete this plan? Existing enrollments will remain.')) return
    const { error } = await supabase.from('gold_savings_plans').delete().eq('id', id)
    if (error) toast.error(error.message)
    else {
      toast.success('Plan deleted')
      loadData()
    }
  }

  function formatDate(d) {
    if (!d) return '-'
    return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  }

  function calcGoldGrams(amount) {
    if (!goldRate) return null
    return amount / goldRate.rate_24k
  }

  const totalSavings = enrollments.reduce((sum, e) => sum + (e.total_paid || 0), 0)
  const activeEnrollments = enrollments.filter(e => e.status === 'active').length

  return (
    <div className="p-4">
      <h1 className="text-xl font-bold text-navy-900 mb-4">Gold Savings Plans</h1>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <div className="bg-gold-50 rounded-lg p-3 text-center">
          <p className="text-2xl font-bold text-gold-700">{plans.length}</p>
          <p className="text-xs text-gold-600">Plans</p>
        </div>
        <div className="bg-green-50 rounded-lg p-3 text-center">
          <p className="text-2xl font-bold text-green-700">{activeEnrollments}</p>
          <p className="text-xs text-green-600">Active</p>
        </div>
        <div className="bg-blue-50 rounded-lg p-3 text-center">
          <p className="text-xl font-bold text-blue-700">₹{(totalSavings / 1000).toFixed(1)}K</p>
          <p className="text-xs text-blue-600">Collected</p>
        </div>
      </div>

      <div className="flex gap-2 mb-4">
        {['plans', 'enrollments', 'transactions'].map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
              activeTab === tab 
                ? 'bg-gold-500 text-navy-900' 
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="w-10 h-10 border-4 border-gold-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : activeTab === 'plans' ? (
        <>
          <button
            onClick={openNew}
            className="w-full mb-4 px-4 py-3 bg-gold-500 text-navy-900 font-semibold rounded-lg hover:bg-gold-400 flex items-center justify-center gap-2"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Create New Plan
          </button>

          {plans.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No plans yet. Create your first gold savings plan!
            </div>
          ) : (
            <div className="space-y-3">
              {plans.map(p => {
                const enrollCount = enrollments.filter(e => e.plan_id === p.id).length
                return (
                  <div key={p.id} className="bg-white rounded-xl shadow-sm p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <h3 className="font-semibold text-navy-900">{p.name}</h3>
                        <p className="text-sm text-gray-600">
                          {p.duration_months} months • Min ₹{p.min_monthly_amount?.toLocaleString('en-IN')}/month
                        </p>
                      </div>
                      <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${
                        p.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                      }`}>
                        {p.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    {p.bonus_percent > 0 && (
                      <p className="text-sm text-gold-600 mb-2">+{p.bonus_percent}% bonus on completion</p>
                    )}
                    <p className="text-xs text-gray-500 mb-3">{enrollCount} enrollment{enrollCount !== 1 ? 's' : ''}</p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => togglePlanActive(p)}
                        className={`flex-1 px-3 py-1.5 text-sm font-medium rounded-lg ${
                          p.is_active 
                            ? 'bg-gray-100 text-gray-700 hover:bg-gray-200' 
                            : 'bg-green-100 text-green-700 hover:bg-green-200'
                        }`}
                      >
                        {p.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        onClick={() => openEdit(p)}
                        className="p-1.5 rounded-lg bg-blue-100 text-blue-700 hover:bg-blue-200"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                      <button
                        onClick={() => handleDelete(p.id)}
                        className="p-1.5 rounded-lg bg-red-100 text-red-700 hover:bg-red-200"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      ) : activeTab === 'enrollments' ? (
        enrollments.length === 0 ? (
          <div className="text-center py-8 text-gray-500">No enrollments yet.</div>
        ) : (
          <div className="space-y-3">
            {enrollments.map(e => {
              const progress = e.total_paid / (e.plan?.min_monthly_amount * e.plan?.duration_months || 1) * 100
              const goldGrams = calcGoldGrams(e.total_paid)
              return (
                <div key={e.id} className="bg-white rounded-xl shadow-sm p-4">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <p className="font-semibold text-navy-900">{e.customer?.full_name}</p>
                      <p className="text-sm text-gray-600">{e.plan?.name}</p>
                    </div>
                    <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${
                      e.status === 'active' ? 'bg-green-100 text-green-700' :
                      e.status === 'completed' ? 'bg-blue-100 text-blue-700' :
                      'bg-gray-100 text-gray-600'
                    }`}>
                      {e.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-sm mb-2">
                    <span className="text-gray-600">₹{e.total_paid?.toLocaleString('en-IN')} saved</span>
                    {goldGrams && <span className="text-gold-600">{goldGrams.toFixed(3)}g gold</span>}
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-2">
                    <div 
                      className="bg-gold-500 h-2 rounded-full transition-all"
                      style={{ width: `${Math.min(progress, 100)}%` }}
                    />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {e.installments_paid || 0} of {e.plan?.duration_months} months • Started {formatDate(e.created_at)}
                  </p>
                </div>
              )
            })}
          </div>
        )
      ) : (
        transactions.length === 0 ? (
          <div className="text-center py-8 text-gray-500">No transactions yet.</div>
        ) : (
          <div className="space-y-2">
            {transactions.map(tx => (
              <div key={tx.id} className="bg-white rounded-lg p-3 flex items-center justify-between">
                <div>
                  <p className="font-medium text-navy-900">{tx.savings?.customer?.full_name}</p>
                  <p className="text-xs text-gray-500">{formatDate(tx.created_at)}</p>
                </div>
                <div className="text-right">
                  <p className={`font-semibold ${tx.type === 'deposit' ? 'text-green-600' : 'text-red-600'}`}>
                    {tx.type === 'deposit' ? '+' : '-'}₹{tx.amount?.toLocaleString('en-IN')}
                  </p>
                  <p className="text-xs text-gray-500">{tx.type}</p>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white px-4 py-3 border-b flex items-center justify-between">
              <h2 className="text-lg font-bold text-navy-900">
                {editing ? 'Edit Plan' : 'Create Plan'}
              </h2>
              <button onClick={() => setShowModal(false)} className="p-1 hover:bg-gray-100 rounded">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleSave} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Plan Name *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Gold Saver 12-Month"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Duration (months)</label>
                  <input
                    type="number"
                    min={1}
                    value={form.duration_months}
                    onChange={e => setForm(f => ({ ...f, duration_months: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Min Monthly (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.min_monthly_amount}
                    onChange={e => setForm(f => ({ ...f, min_monthly_amount: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Bonus on Completion (%)</label>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={form.bonus_percent}
                  onChange={e => setForm(f => ({ ...f, bonus_percent: e.target.value }))}
                  placeholder="0"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                />
                <p className="text-xs text-gray-500 mt-1">Extra gold value added when plan completes</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
                />
              </div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))}
                  className="w-4 h-4 text-gold-500 border-gray-300 rounded focus:ring-gold-400"
                />
                <span className="text-sm text-gray-700">Active (visible to customers)</span>
              </label>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 px-4 py-2 bg-gold-500 text-navy-900 font-semibold rounded-lg hover:bg-gold-400 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editing ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
