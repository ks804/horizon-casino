import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";

// Call inside request-time code only (server components, actions, route handlers).
export async function createClient() {
  const cookieStore = await cookies();
  // With partialPrefetching, cookies() can resolve during a runtime prerender,
  // and supabase-js reads Date.now() while loading the session. io() keeps
  // everything after it out of prerenders; during a real request it resolves
  // immediately.
  await io();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component: the proxy refreshes the session.
          }
        },
      },
    },
  );
}
