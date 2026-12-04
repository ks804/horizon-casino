import { createBrowserClient } from "@supabase/ssr";

// Call inside event handlers or effects only, never at module load.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
