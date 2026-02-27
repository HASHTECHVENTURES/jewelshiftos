import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../context/ToastContext'

export default function GoldSavings({ retailerId }) {
  const { toast } = useToast()
  const [plans, setPlans] = useState([])
  const [enrollments, setEnrollments] = useState([])
  const [transactions, setTransactions] = useState([])
  const [goldRate, setGoldRate] = useState(null)
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState(null)
  const [activeTab, setActiveTab] = useState('plans')
  const [showEnrollModal, setShowEnrollModal] = useState(false)
  const [selectedPlan, setSelectedPlan] = useState(null)
  const [enrolling, setEnrolling] = useState(false)
  const [selectedEnrollment, setSelectedEnrollment] = useState(null)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paying, setPaying] = useState(false)

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => setUser(user))
  }, [])

  const loadEnrollments = useCallback(async () => {
    if (!user?.id || !retailerId) return
    
    const { data } = await supabase
      .from('customer_gold_savings')
      .select('*, plan:gold_savings_plans(*)')
      .eq('customer_id', user.id)
      .eq('retailer_id', retailerId)
      .order('created_at', { ascending: false })
    
    setEnrollments(data ?? [])
    
    if (data && data.length > 0) {
      const enrollmentIds = data.map(e => e.id)
      const { data: txData } = await supabase
        .from('gold_savings_transactions')
        .select('*')
        .in('enrollment_id', enrollmentIds)
        .order('created_at', { ascending: false })
      setTransactions(txData ?? [])
    }
  }, [user?.id, retailerId])

  const loadData = useCallback(async () => {
    if (!retailerId) {
      setLoading(false)
      return
    }

    const [plansRes, rateRes] = await Promise.all([
      supabase.from('gold_savings_plans').select('*').eq('retailer_id', retailerId).eq('is_active', true).order('created_at', { ascending: false }),
      supabase.from('gold_rate').select('*').order('effective_date', { ascending: false }).limit(1).maybeSingle(),
    ])

    setPlans(plansRes.data ?? [])
    setGoldRate(rateRes.data)
    setLoading(false)
  }, [retailerId])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    loadEnrollments()
  }, [loadEnrollments])

  useEffect(() => {
    const channel = supabase.channel('customer-gold-savings-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gold_rate' }, () => loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customer_gold_savings' }, () => loadEnrollments())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gold_savings_transactions' }, () => loadEnrollments())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [loadData, loadEnrollments])

  async function handleEnroll() {
    if (!selectedPlan || !user) return
    setEnrolling(true)

    const { error } = await supabase
      .from('customer_gold_savings')
      .insert({
        customer_id: user.id,
        retailer_id: retailerId,
        plan_id: selectedPlan.id,
        status: 'active',
        installments_paid: 0,
      })

    setEnrolling(false)
    if (error) {
      toast.error(error.message)
    } else {
      toast.success('Enrolled successfully!')
      setShowEnrollModal(false)
      setSelectedPlan(null)
      loadEnrollments()
      setActiveTab('savings')
    }
  }

  function openEnrollModal(plan) {
    const isEnrolled = enrollments.some(e => e.plan_id === plan.id && e.status === 'active')
    if (isEnrolled) {
      toast.info('You are already enrolled in this plan')
      return
    }
    setSelectedPlan(plan)
    setShowEnrollModal(true)
  }

  function openPaymentModal(enrollment) {
    setSelectedEnrollment(enrollment)
    setPaymentAmount(enrollment.plan?.min_monthly_amount?.toString() || '500')
    setShowPaymentModal(true)
  }

  async function handlePayment() {
    if (!selectedEnrollment || !paymentAmount) return
    const amount = parseFloat(paymentAmount)
    if (amount <= 0) {
      toast.error('Enter a valid amount')
      return
    }

    setPaying(true)
    
    const newMonths = (selectedEnrollment.installments_paid || 0) + 1
    
    // Calculate gold credited based on current gold rate
    const goldRate24k = goldRate?.rate_24k || 6000
    const goldCredited = amount / goldRate24k
    
    const { error: txError } = await supabase
      .from('gold_savings_transactions')
      .insert({
        enrollment_id: selectedEnrollment.id,
        amount_paid: amount,
        gold_credited_gm: goldCredited,
        rate_per_gm: goldRate24k,
      })

    if (txError) {
      toast.error(txError.message)
      setPaying(false)
      return
    }

    const updates = {
      installments_paid: newMonths,
      accumulated_gold_gm: (selectedEnrollment.accumulated_gold_gm || 0) + goldCredited,
    }
    
    if (newMonths >= selectedEnrollment.plan?.duration_months) {
      updates.status = 'completed'
    }

    const { error } = await supabase
      .from('customer_gold_savings')
      .update(updates)
      .eq('id', selectedEnrollment.id)

    setPaying(false)
    if (error) {
      toast.error(error.message)
    } else {
      toast.success('Payment recorded!')
      setShowPaymentModal(false)
      loadEnrollments()
    }
  }

  function calcGoldGrams(amount) {
    if (!goldRate) return null
    return amount / goldRate.rate_24k
  }

  // Calculate total paid for a specific enrollment from transactions
  function getEnrollmentTotal(enrollmentId) {
    return transactions
      .filter(t => t.enrollment_id === enrollmentId)
      .reduce((sum, t) => sum + (t.amount_paid || 0), 0)
  }

  function formatDate(d) {
    if (!d) return '-'
    return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  }

  if (!retailerId) {
    return (
      <div className="p-6 text-center text-gray-500">
        <p>Please select a store to access Gold Savings.</p>
      </div>
    )
  }

  if (loading) return (
    <div className="p-6 flex justify-center"><div className="w-10 h-10 border-4 border-gold-500 border-t-transparent rounded-full animate-spin" /></div>
  )

  // Calculate total saved from transactions
  const totalSaved = enrollments.reduce((sum, e) => {
    const enrollmentTransactions = transactions.filter(t => t.enrollment_id === e.id)
    const enrollmentTotal = enrollmentTransactions.reduce((txSum, t) => txSum + (t.amount_paid || 0), 0)
    return sum + enrollmentTotal
  }, 0)
  const totalGold = calcGoldGrams(totalSaved)

  return (
    <div className="p-4 pb-8">
      <h1 className="text-xl font-display font-bold text-navy-900 mb-4">Gold Savings</h1>

      <div className="mb-4 p-4 bg-gradient-to-br from-gold-400 to-gold-500 rounded-2xl text-navy-900">
        <p className="text-xs uppercase tracking-wider opacity-70">Your Gold Savings</p>
        <p className="text-2xl font-bold mt-1">₹{totalSaved.toLocaleString('en-IN')}</p>
        {totalGold && <p className="text-sm opacity-80 mt-0.5">{totalGold.toFixed(3)}g gold (at current rate)</p>}
      </div>

      <div className="mb-4 p-3 bg-navy-900 rounded-xl text-white flex items-center justify-between">
        <div>
          <p className="text-[10px] text-gray-400 uppercase tracking-wider">24K Gold Rate</p>
          <p className="text-lg font-bold">₹{(goldRate?.rate_24k || 0).toLocaleString('en-IN')}/g</p>
        </div>
        <svg className="w-8 h-8 text-gold-400" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
        </svg>
      </div>

      <div className="flex gap-2 mb-4">
        {['plans', 'savings', 'history'].map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`flex-1 px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
              activeTab === tab 
                ? 'bg-gold-500 text-navy-900' 
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {tab === 'plans' ? 'Plans' : tab === 'savings' ? 'My Savings' : 'History'}
          </button>
        ))}
      </div>

      {activeTab === 'plans' && (
        <>
          {plans.length === 0 ? (
            <p className="text-gray-500 text-sm text-center py-8">No gold savings plans available at the moment.</p>
          ) : (
            <div className="space-y-3">
              {plans.map(p => {
                const isEnrolled = enrollments.some(e => e.plan_id === p.id && e.status === 'active')
                const totalValue = p.min_monthly_amount * p.duration_months
                return (
                  <div key={p.id} className="p-4 bg-white rounded-xl shadow-sm">
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <p className="font-semibold text-navy-900">{p.name}</p>
                        <p className="text-sm text-gray-600">{p.duration_months} months plan</p>
                      </div>
                      {isEnrolled && (
                        <span className="px-2 py-0.5 text-xs font-medium bg-green-100 text-green-700 rounded-full">Enrolled</span>
                      )}
                    </div>
                    <div className="flex items-center gap-4 text-sm mb-3">
                      <div>
                        <p className="text-gray-500">Min/month</p>
                        <p className="font-semibold text-navy-900">₹{p.min_monthly_amount?.toLocaleString('en-IN')}</p>
                      </div>
                      <div>
                        <p className="text-gray-500">Total</p>
                        <p className="font-semibold text-navy-900">₹{totalValue.toLocaleString('en-IN')}</p>
                      </div>
                      {p.bonus_percent > 0 && (
                        <div>
                          <p className="text-gray-500">Bonus</p>
                          <p className="font-semibold text-gold-600">+{p.bonus_percent}%</p>
                        </div>
                      )}
                    </div>
                    {p.description && <p className="text-xs text-gray-500 mb-3">{p.description}</p>}
                    <button
                      onClick={() => openEnrollModal(p)}
                      disabled={isEnrolled}
                      className={`w-full py-2 text-sm font-semibold rounded-lg transition-colors ${
                        isEnrolled 
                          ? 'bg-gray-100 text-gray-500 cursor-not-allowed' 
                          : 'bg-gold-500 text-navy-900 hover:bg-gold-400'
                      }`}
                    >
                      {isEnrolled ? 'Already Enrolled' : 'Enroll Now'}
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {activeTab === 'savings' && (
        <>
          {enrollments.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-gray-500 mb-3">You haven't enrolled in any gold savings plan yet.</p>
              <button
                onClick={() => setActiveTab('plans')}
                className="px-4 py-2 bg-gold-500 text-navy-900 font-semibold rounded-lg hover:bg-gold-400"
              >
                View Plans
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {enrollments.map(e => {
                const progress = e.installments_paid / (e.plan?.duration_months || 1) * 100
                const totalPaid = getEnrollmentTotal(e.id)
                const goldGrams = calcGoldGrams(totalPaid)
                return (
                  <div key={e.id} className="p-4 bg-white rounded-xl shadow-sm">
                    <div className="flex items-center justify-between mb-2">
                      <p className="font-semibold text-navy-900">{e.plan?.name}</p>
                      <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${
                        e.status === 'active' ? 'bg-green-100 text-green-700' :
                        e.status === 'completed' ? 'bg-blue-100 text-blue-700' :
                        'bg-gray-100 text-gray-600'
                      }`}>
                        {e.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm mb-2">
                      <span className="text-gray-600">₹{totalPaid.toLocaleString('en-IN')} saved</span>
                      {goldGrams && <span className="text-gold-600 font-medium">{goldGrams.toFixed(3)}g gold</span>}
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-2 mb-2">
                      <div 
                        className="bg-gold-500 h-2 rounded-full transition-all"
                        style={{ width: `${Math.min(progress, 100)}%` }}
                      />
                    </div>
                    <p className="text-xs text-gray-500 mb-3">
                      {e.installments_paid || 0} of {e.plan?.duration_months} months completed
                    </p>
                    {e.status === 'active' && (
                      <button
                        onClick={() => openPaymentModal(e)}
                        className="w-full py-2 bg-green-600 text-white text-sm font-semibold rounded-lg hover:bg-green-700"
                      >
                        Make Payment
                      </button>
                    )}
                    {e.status === 'completed' && e.plan?.bonus_percent > 0 && (
                      <div className="bg-gold-50 rounded-lg p-2 text-center">
                        <p className="text-xs text-gold-700">Congratulations! You earned a {e.plan.bonus_percent}% bonus</p>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {activeTab === 'history' && (
        <>
          {transactions.length === 0 ? (
            <p className="text-gray-500 text-sm text-center py-8">No transactions yet.</p>
          ) : (
            <div className="space-y-2">
              {transactions.map(tx => (
                <div key={tx.id} className="bg-white rounded-lg p-3 flex items-center justify-between">
                  <div>
                    <p className="font-medium text-navy-900">Payment</p>
                    <p className="text-xs text-gray-500">{formatDate(tx.paid_at || tx.created_at)}</p>
                    <p className="text-xs text-gray-400">{tx.gold_credited_gm?.toFixed(3)}g gold</p>
                  </div>
                  <p className="font-semibold text-green-600">
                    +₹{tx.amount_paid?.toLocaleString('en-IN')}
                  </p>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {showEnrollModal && selectedPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl w-full max-w-sm p-6">
            <h2 className="text-lg font-bold text-navy-900 mb-4">Enroll in Plan</h2>
            <div className="bg-cream-50 rounded-lg p-4 mb-4">
              <p className="font-semibold text-navy-900">{selectedPlan.name}</p>
              <p className="text-sm text-gray-600">{selectedPlan.duration_months} months</p>
              <p className="text-sm text-gray-600">Min ₹{selectedPlan.min_monthly_amount?.toLocaleString('en-IN')}/month</p>
              {selectedPlan.bonus_percent > 0 && (
                <p className="text-sm text-gold-600 mt-1">+{selectedPlan.bonus_percent}% bonus on completion</p>
              )}
            </div>
            <p className="text-sm text-gray-600 mb-4">
              By enrolling, you commit to saving at least ₹{selectedPlan.min_monthly_amount?.toLocaleString('en-IN')} every month for {selectedPlan.duration_months} months.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowEnrollModal(false)}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleEnroll}
                disabled={enrolling}
                className="flex-1 px-4 py-2 bg-gold-500 text-navy-900 font-semibold rounded-lg hover:bg-gold-400 disabled:opacity-50"
              >
                {enrolling ? 'Enrolling...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showPaymentModal && selectedEnrollment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl w-full max-w-sm p-6">
            <h2 className="text-lg font-bold text-navy-900 mb-4">Record Payment</h2>
            
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-4">
              <p className="text-xs text-blue-700 font-medium">💳 Demo Payment</p>
              <p className="text-xs text-blue-600 mt-1">This is a simulated payment. In production, integrate with a real payment gateway.</p>
            </div>
            
            <p className="text-sm text-gray-600 mb-2">Plan: {selectedEnrollment.plan?.name}</p>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Amount (₹)</label>
              <input
                type="number"
                value={paymentAmount}
                onChange={e => setPaymentAmount(e.target.value)}
                min={selectedEnrollment.plan?.min_monthly_amount || 1}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-400"
              />
              <p className="text-xs text-gray-500 mt-1">Min: ₹{selectedEnrollment.plan?.min_monthly_amount?.toLocaleString('en-IN')}</p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowPaymentModal(false)}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handlePayment}
                disabled={paying}
                className="flex-1 px-4 py-2 bg-green-600 text-white font-semibold rounded-lg hover:bg-green-700 disabled:opacity-50"
              >
                {paying ? 'Processing...' : 'Pay Now'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
