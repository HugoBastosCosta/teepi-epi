import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://mzzpikzvpmyebsszqjdt.supabase.co'
const supabaseKey = 'sb_publishable_DtIYUUDXa3Ew2fxw3T9QOQ_swXPMKR8'

export const supabase = createClient(supabaseUrl, supabaseKey)