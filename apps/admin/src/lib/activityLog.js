import { supabase } from './supabase'

export async function logActivity(action, entityType, entityId, details = {}) {
  const { data: { user } } = await supabase.auth.getUser()
  await supabase.from('admin_activity_log').insert({
    action,
    entity_type: entityType,
    entity_id: entityId ?? null,
    done_by: user?.id ?? null,
    details,
  })
}
