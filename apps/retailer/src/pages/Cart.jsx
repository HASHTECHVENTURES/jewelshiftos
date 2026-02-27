import { Link } from 'react-router-dom'
import { useCart } from '../context/CartContext'

export default function Cart() {
  const { items, updateQuantity, removeItem, count } = useCart()

  const subtotal = items.reduce((s, i) => s + (i.unit_price_at_order || 0) * (i.quantity || 0), 0)

  if (count === 0) {
    return (
      <div className="p-6 text-center">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-cream-200 flex items-center justify-center text-gold-400">
          <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
        </div>
        <p className="text-navy-900 font-medium">Your cart is empty</p>
        <p className="text-sm text-gray-500 mt-1">Add products from the catalog.</p>
        <Link to="/" className="inline-block mt-6 px-6 py-3 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 font-semibold rounded-xl">Browse catalog</Link>
      </div>
    )
  }

  return (
    <div className="p-4 pb-8">
      <h1 className="text-xl font-display font-bold text-navy-900 mb-4">Your cart</h1>

      <div className="mb-4 py-2.5 px-4 bg-navy-900 rounded-xl text-center">
        <p className="text-gold-400 text-sm font-medium">Price locked for 10 min</p>
        <p className="text-gray-400 text-xs mt-0.5">Live gold pricing may update after lock expires.</p>
      </div>

      <div className="space-y-4">
        {items.map(i => {
          const product = i.product || {}
          const lineTotal = (i.unit_price_at_order || 0) * (i.quantity || 0)
          return (
            <div key={i.product_id} className="bg-white rounded-2xl border border-gray-100 p-4 flex gap-4">
              <div className="w-20 h-20 rounded-xl bg-cream-200 flex-shrink-0 overflow-hidden">
                {product.image_url ? (
                  <img src={product.image_url} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xl text-gold-400 font-display">{product.category?.[0] || '?'}</div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-navy-900 truncate">{product.name || product.sku}</p>
                <p className="text-xs text-gray-500">{product.karat || '22K'} • {Number(product.net_weight_gm) || 0}g</p>
                <div className="flex items-center gap-2 mt-2">
                  <button type="button" onClick={() => updateQuantity(i.product_id, (i.quantity || 1) - 1)} className="w-8 h-8 rounded-lg border border-gray-200 flex items-center justify-center text-navy-700 hover:bg-cream-100">−</button>
                  <span className="w-8 text-center text-sm font-medium">{i.quantity}</span>
                  <button type="button" onClick={() => updateQuantity(i.product_id, (i.quantity || 1) + 1)} className="w-8 h-8 rounded-lg border border-gray-200 flex items-center justify-center text-navy-700 hover:bg-cream-100">+</button>
                  <button type="button" onClick={() => removeItem(i.product_id)} className="ml-2 text-red-500 hover:text-red-600 text-sm">Remove</button>
                </div>
              </div>
              <div className="text-right">
                <p className="font-semibold text-navy-900">₹{lineTotal.toLocaleString('en-IN')}</p>
                <p className="text-xs text-gray-500">₹{(i.unit_price_at_order || 0).toLocaleString('en-IN')} each</p>
              </div>
            </div>
          )
        })}
      </div>

      <div className="mt-6 bg-white rounded-2xl border border-gray-100 p-5">
        <div className="flex justify-between text-sm mb-2">
          <span className="text-gray-600">Subtotal</span>
          <span className="font-semibold text-navy-900">₹{subtotal.toLocaleString('en-IN')}</span>
        </div>
        <p className="text-xs text-gray-500 mt-2">GST and delivery may apply at checkout.</p>
        <Link to="/checkout" className="mt-4 block w-full py-3.5 bg-gradient-to-r from-gold-400 to-gold-500 text-navy-900 font-semibold rounded-xl text-center hover:shadow-lg hover:shadow-gold-400/25 transition-all">
          Proceed to checkout
        </Link>
      </div>
    </div>
  )
}
