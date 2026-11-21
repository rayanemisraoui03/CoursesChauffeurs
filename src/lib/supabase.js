import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(url && key && !url.includes("VOTRE-PROJET"));

// persistSession + autoRefreshToken : le chauffeur reste connecté
// sur son téléphone sans avoir à se reconnecter.
export const supabase = isConfigured
  ? createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: "courses-chauffeurs-auth" },
    })
  : null;
