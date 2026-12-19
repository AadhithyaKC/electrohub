import { NextResponse } from 'next/server';
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { isValidUuid } from '@/lib/urlValidation';

export async function POST(request: Request) {
  try {
    const origin = request.headers.get('origin');
    const host = request.headers.get('host');
    if (origin && host) {
      try {
        if (new URL(origin).host !== host) {
          return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
        }
      } catch {
        return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
      }
    }

    const { userId } = (await request.json()) as { userId?: string };
    if (!isValidUuid(userId)) {
      return NextResponse.json(
        { error: 'Invalid target userId.' },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user: caller },
    } = await supabase.auth.getUser();

    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    if (caller.id === userId) {
      return NextResponse.json(
        { error: 'Head admin cannot delete their own account.' },
        { status: 400 }
      );
    }

    const { data: callerProfile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', caller.id)
      .maybeSingle();

    if (callerProfile?.role !== 'head_admin') {
      return NextResponse.json(
        { error: 'Only Head Admin can delete users.' },
        { status: 403 }
      );
    }

    const { data: targetProfile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle();

    if (targetProfile?.role === 'head_admin') {
      return NextResponse.json(
        { error: 'Cannot delete a Head Admin account.' },
        { status: 403 }
      );
    }

    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

    if (serviceRoleKey && supabaseUrl) {
      const adminClient = createSupabaseAdmin(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { error: deleteErr } = await adminClient.auth.admin.deleteUser(
        userId
      );
      if (deleteErr) {
        console.error('[delete-user] auth delete failed');
        return NextResponse.json(
          { error: 'Failed to delete user.' },
          { status: 500 }
        );
      }
      return NextResponse.json({ success: true });
    }

    const { error: rpcErr } = await supabase.rpc('head_admin_delete_user', {
      target_user_id: userId,
    });

    if (rpcErr) {
      console.error('[delete-user] rpc delete failed');
      return NextResponse.json(
        { error: 'Failed to delete user.' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: 'Invalid request.' },
      { status: 400 }
    );
  }
}
