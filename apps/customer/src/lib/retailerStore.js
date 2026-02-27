// Manages which retailer store the customer has selected.
// Stored in localStorage so it persists across page reloads.

const KEY = 'jewelshift_selected_retailer'

export function getSelectedRetailerId() {
  try { return localStorage.getItem(KEY) || null } catch { return null }
}

export function setSelectedRetailerId(id) {
  try {
    if (id) localStorage.setItem(KEY, id)
    else localStorage.removeItem(KEY)
  } catch {}
}

export function clearSelectedRetailer() {
  try { localStorage.removeItem(KEY) } catch {}
}
