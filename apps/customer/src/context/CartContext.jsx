import { createContext, useContext, useState, useCallback } from 'react'

const CartContext = createContext(null)

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    try {
      const raw = localStorage.getItem('jewelshift-customer-cart')
      return raw ? JSON.parse(raw) : []
    } catch {
      return []
    }
  })

  const persist = useCallback((next) => {
    setItems(prev => {
      const nextItems = typeof next === 'function' ? next(prev) : next
      try {
        localStorage.setItem('jewelshift-customer-cart', JSON.stringify(nextItems))
      } catch {}
      return nextItems
    })
  }, [])

  const addItem = useCallback((item) => {
    persist(prev => {
      const productId = item.retail_product_id
      const existing = prev.find(i => i.retail_product_id === productId)
      const q = (existing?.quantity || 0) + (item.quantity || 1)
      const price = item.unit_price ?? existing?.unit_price ?? existing?.unit_price_at_order
      if (price == null) return prev
      const rest = prev.filter(i => i.retail_product_id !== productId)
      return [...rest, { 
        retail_product_id: productId, 
        retail_product: item.retail_product || existing?.retail_product, 
        quantity: q, 
        unit_price: price,
        unit_price_at_order: price,
      }]
    })
  }, [persist])

  const updateQuantity = useCallback((productId, quantity) => {
    if (quantity < 1) {
      persist(prev => prev.filter(i => i.retail_product_id !== productId))
      return
    }
    persist(prev => prev.map(i => i.retail_product_id === productId ? { ...i, quantity } : i))
  }, [persist])

  const removeItem = useCallback((productId) => {
    persist(prev => prev.filter(i => i.retail_product_id !== productId))
  }, [persist])

  const clearCart = useCallback(() => {
    persist([])
  }, [persist])

  const count = items.reduce((s, i) => s + (i.quantity || 0), 0)

  return (
    <CartContext.Provider value={{ items, addItem, updateQuantity, removeItem, clearCart, count }}>
      {children}
    </CartContext.Provider>
  )
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside CartProvider')
  return ctx
}
