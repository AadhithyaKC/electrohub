import { NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  const nextParam = searchParams.get('next');
  const defaultNext = type === 'recovery' ? '/reset-password' : '/';
  const next = nextParam ?? defaultNext;
  const safeNext =
    next.startsWith('/') && !next.startsWith('//') && !next.includes('\\')
      ? next
      : '/';

  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const email = user?.email?.toLowerCase() ?? '';
      const provider = user?.app_metadata?.provider;
      if (provider === 'google' && !email.endsWith('@skcet.ac.in')) {
        await supabase.auth.signOut();
        return NextResponse.redirect(`${origin}/login?error=skcet_email_required`);
      }
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
  }

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    if (!error) {
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
    if (type === 'recovery') {
      return NextResponse.redirect(
        `${origin}/reset-password?error=${encodeURIComponent(error.message)}`
      );
    }
  }

  if (safeNext === '/reset-password') {
    return NextResponse.redirect(
      `${origin}/reset-password?error=${encodeURIComponent('Reset link is invalid or expired. Please request a new one.')}`
    );
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
