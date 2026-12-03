'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import type { ActionState } from '@/lib/errors'

const DEMO = {
  owner: 'owner@shiftboard.demo',
  manager: 'manager@shiftboard.demo',
  worker: 'worker@shiftboard.demo',
} as const

/** One-click demo login. The demo password stays on the server. */
export async function demoSignIn(form: FormData) {
  const role = z.enum(['owner', 'manager', 'worker']).catch('manager').parse(form.get('role'))
  const password = process.env.DEMO_PASSWORD
  if (!password) throw new Error('DEMO_PASSWORD is not set')
  const supabase = await createClient()
  await supabase.auth.signOut()
  const { error } = await supabase.auth.signInWithPassword({ email: DEMO[role], password })
  if (error) redirect(`/login?error=${encodeURIComponent('Demo is resetting, try again in a minute')}`)
  redirect('/app')
}

const credentials = z.object({
  email: z.string().trim().email('Enter a valid e-mail'),
  password: z.string().min(8, 'Password needs at least 8 characters'),
  name: z.string().trim().max(80).optional(),
})

export async function signIn(_: ActionState, form: FormData): Promise<ActionState> {
  const v = credentials.safeParse(Object.fromEntries(form))
  if (!v.success) return { error: v.error.issues[0].message }
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email: v.data.email, password: v.data.password })
  if (error) return { error: error.message }
  redirect('/app')
}

export async function signUp(_: ActionState, form: FormData): Promise<ActionState> {
  const v = credentials.safeParse(Object.fromEntries(form))
  if (!v.success) return { error: v.error.issues[0].message }
  if (v.data.email.endsWith('@shiftboard.demo')) return { error: 'That domain is reserved for the demo.' }
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email: v.data.email,
    password: v.data.password,
    options: { data: { full_name: v.data.name || v.data.email.split('@')[0] } },
  })
  if (error) return { error: error.message }
  if (!data.session) return { ok: 'Check your inbox to confirm the e-mail, then sign in.' }
  redirect('/app')
}

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/')
}
