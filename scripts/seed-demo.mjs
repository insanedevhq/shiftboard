// Creates (or updates) the five demo accounts through the Supabase Admin API,
// then builds the demo team. Run once after applying the migrations:
//   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SECRET_KEY=... DEMO_PASSWORD=... node scripts/seed-demo.mjs
import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY
const password = process.env.DEMO_PASSWORD
if (!url || !key || !password) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY and DEMO_PASSWORD')

const admin = createClient(url, key, { auth: { persistSession: false } })
const people = [
  ['owner', 'Olena Koval'],
  ['manager', 'Max Bondar'],
  ['worker', 'Wes Hrytsenko'],
  ['ira', 'Ira Melnyk'],
  ['taras', 'Taras Lysenko'],
]

const { data: list, error: listError } = await admin.auth.admin.listUsers({ perPage: 1000 })
if (listError) throw listError

for (const [handle, fullName] of people) {
  const email = `${handle}@shiftboard.demo`
  const existing = list.users.find((u) => u.email === email)
  const attrs = { password, email_confirm: true, user_metadata: { full_name: fullName } }
  const { error } = existing
    ? await admin.auth.admin.updateUserById(existing.id, attrs)
    : await admin.auth.admin.createUser({ email, ...attrs })
  if (error) throw error
  console.log(existing ? 'updated' : 'created', email)
}

const { data, error } = await admin.rpc('reset_demo')
if (error) throw error
console.log('demo team', data)
