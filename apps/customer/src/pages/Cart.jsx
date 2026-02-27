import { Link, useNavigate } from 'react-router-dom'
import { useCart } from '../context/CartContext'
import { useToast } from '../context/ToastContext'

export default function Cart() {
  const { items, updateQuantity, removeItem, count } = useCart()
  const { toast } = useToast()
  const navigate = useNavigate()
  const subtotal = items.reduce((s, i) => s + (i.unit_price || i.unit_price_at_order || 0) * (i.quantity || 0), 0)

  function handleRemove(productId) {
    removeItem(productId)
    toast.success('Item removed from cart')
  }

  if (count === 0) {
    return (
      <div className="p-6 text-center">
        <div className="w-16 h-16 mx-auto mb-4 bg-gray-100 rounded-full flex items-center justify-center">
          <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-navy-900 mb-2">Your cart is empty</h2>
        <p className="text-gray-500 mb-4">Add items to get started</p>
        <Link to="/" className="inline-block py-2 px-6 bg-gold-500 text-navy-900 font-semibold rounded-xl hover:bg-gold-400">
          Browse Catalog
        </Link>
      </div>
    )
  }

  return (
    <div className="p-4 pb-8">
      <h1 className="text-xl font-display font-bold text-navy-900 mb-4">
        Your Cart ({count} item{count !== 1 ? 's' : ''})
      </h1>
      <div className="space-y-3">
        {items.map(i => {
          const product = i.retail_product || i.product || {}
          const unitPrice = i.unit_price || i.unit_price_at_order || 0
          return (
            <div key={i.retail_product_id} className="flex gap-3 bg-white rounded-xl border border-gray-100 p-3">
              <Link to={`/product/${i.retail_product_id}`} className="w-20 h-20 rounded-lg bg-cream-200 flex-shrink-0 overflow-hidden">
                {product.image_url ? (
                  <img src={product.image_url} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-400">◆</div>
                )}
              </Link>
              <div className="flex-1 min-w-0">
                <Link to={`/product/${i.retail_product_id}`}>
                  <p className="font-medium text-navy-900 truncate">{product.name}</p>
                </Link>
                <p className="text-xs text-gray-500">{product.karat} • {product.weight_grams}g</p>
                <p className="text-gold-600 font-semibold mt-1">
                  ₹{(unitPrice * (i.quantity || 0)).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                </p>
                <div className="flex items-center gap-2 mt-2">
                  <button 
                    onClick={() => updateQuantity(i.retail_product_id, (i.quantity || 1) - 1)} 
                    className="w-8 h-8 rounded-lg border border-gray-200 flex items-center justify-center text-sm hover:bg-gray-50"
                  >
                    −
                  </button>
                  <span className="w-6 text-center text-sm font-medium">{i.quantity || 1}</span>
                  <button 
                    onClick={() => updateQuantity(i.retail_product_id, (i.quantity || 1) + 1)} 
                    className="w-8 h-8 rounded-lg border border-gray-200 flex items-center justify-center text-sm hover:bg-gray-50"
                  >
                    +
                  </button>
                  <button 
                    onClick={() => handleRemove(i.retail_product_id)} 
                    className="ml-auto p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>
      <div className="mt-6 p-4 bg-white rounded-xl border border-gray-100">
        <div className="flex justify-between items-center mb-4">
          <span className="text-gray-600">Subtotal</span>
          <span className="text-xl font-bold text-navy-900">₹{subtotal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
        </div>
        <button 
          onClick={() => navigate('/checkout')} 
          className="w-full py-3 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 font-semibold rounded-xl hover:from-gold-500 hover:to-gold-400"
        >
          Proceed to Checkout
        </button>
        <Link to="/" className="block mt-3 text-center text-sm text-gray-500 hover:text-navy-700">
          Continue Shopping
        </Link>
      </div>
    </div>
  )
}
