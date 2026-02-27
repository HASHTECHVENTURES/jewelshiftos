import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'

const WishlistContext = createContext()

export function WishlistProvider({ children }) {
  const [wishlist, setWishlist] = useState([])
  const [loading, setLoading] = useState(true)

  const loadWishlist = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setWishlist([])
      setLoading(false)
      return
    }

    const { data, error } = await supabase
      .from('wishlists')
      .select('retail_product_id')
      .eq('user_id', user.id)

    if (!error && data) {
      setWishlist(data.map(w => w.retail_product_id))
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    loadWishlist()
    
    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
      loadWishlist()
    })

    return () => subscription?.unsubscribe()
  }, [loadWishlist])

  const isInWishlist = useCallback((productId) => {
    return wishlist.includes(productId)
  }, [wishlist])

  const addToWishlist = useCallback(async (productId) => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return false

    const { error } = await supabase
      .from('wishlists')
      .insert({ user_id: user.id, retail_product_id: productId })

    if (!error) {
      setWishlist(prev => [...prev, productId])
      return true
    }
    return false
  }, [])

  const removeFromWishlist = useCallback(async (productId) => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return false

    const { error } = await supabase
      .from('wishlists')
      .delete()
      .eq('user_id', user.id)
      .eq('retail_product_id', productId)

    if (!error) {
      setWishlist(prev => prev.filter(id => id !== productId))
      return true
    }
    return false
  }, [])

  const toggleWishlist = useCallback(async (productId) => {
    if (isInWishlist(productId)) {
      return removeFromWishlist(productId)
    } else {
      return addToWishlist(productId)
    }
  }, [isInWishlist, addToWishlist, removeFromWishlist])

  return (
    <WishlistContext.Provider value={{
      wishlist,
      wishlistCount: wishlist.length,
      loading,
      isInWishlist,
      addToWishlist,
      removeFromWishlist,
      toggleWishlist,
      reload: loadWishlist,
    }}>
      {children}
    </WishlistContext.Provider>
  )
}

export function useWishlist() {
  const context = useContext(WishlistContext)
  if (!context) {
    throw new Error('useWishlist must be used within a WishlistProvider')
  }
  return context
}
