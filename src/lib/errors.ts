import type { PostgrestError } from '@supabase/supabase-js'

/** Turn database errors into something a person can act on. */
export function friendly(error: PostgrestError | { message: string; code?: string } | null): string | null {
  if (!error) return null
  switch (error.code) {
    case '23P01':
      return 'That person already has a shift overlapping this time.'
    case '23505':
      return 'That already exists.'
    case '42501':
      return error.message.includes('row-level security')
        ? 'The database refused this: your role is not allowed to do it.'
        : error.message
    case 'PGRST116':
      return 'Not found, or not visible to you.'
    default:
      return error.message
  }
}

export type ActionState = { error?: string | null; ok?: string | null }
