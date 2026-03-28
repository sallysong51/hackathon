import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!

// Server-side client with service role - bypasses Row Level Security
// Only use in Server Components, API routes, or server actions
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)
