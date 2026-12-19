import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

const AUTH_COOKIE_OPTIONS = {
  path: '/',
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  maxAge: 60 * 60 * 24 * 30,
};

/**
 * Creates a Supabase client for Server Components, Server Actions, and Route Handlers
 * using Next.js 16 async cookies() with getAll/setAll adapters.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: AUTH_COOKIE_OPTIONS,
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, {
                ...options,
                ...AUTH_COOKIE_OPTIONS,
                maxAge: options?.maxAge ?? AUTH_COOKIE_OPTIONS.maxAge,
              })
            );
          } catch {
            // Ignored when called from a Server Component where setting cookies
            // is not allowed; src/proxy.ts handles session cookie refreshes.
          }
        },
      },
    }
  );
}
