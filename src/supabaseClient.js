import { createClient } from "@supabase/supabase-js"

const RAW_URL = (import.meta.env.VITE_SUPABASE_URL || "").trim()
const RAW_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim()

const SUPABASE_URL =
  RAW_URL === "https://supabase.co" || !RAW_URL
    ? "https://supabase.co"
    : RAW_URL

export const supabaseConfigurado = Boolean(SUPABASE_URL && RAW_KEY && !RAW_KEY.includes("COLE_"))

export const supabase = supabaseConfigurado
  ? createClient(SUPABASE_URL, RAW_KEY)
  : null
