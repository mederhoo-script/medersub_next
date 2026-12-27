import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { getConfiguredServices } from '@/lib/vtu-providers';

export const dynamic = 'force-dynamic';

/**
 * The dashboard needs supplier-aware catalogue fields to route purchases.
 * Keep this endpoint session-authenticated; the sanitized public catalogue is
 * available separately at /api/v1/services.
 */
async function getAuthenticatedUserId() {
    const cookieStore = await cookies();
    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                getAll() {
                    return cookieStore.getAll();
                },
                setAll(cookiesToSet) {
                    cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
                },
            },
        }
    );

    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) return null;
    return user.id;
}

export async function GET() {
    const userId = await getAuthenticatedUserId();
    if (!userId) {
        return NextResponse.json({ status: 'failed', message: 'Authentication required.' }, { status: 401 });
    }

    try {
        const data = await getConfiguredServices();
        return NextResponse.json(data, {
            headers: { 'Cache-Control': 'private, no-store, max-age=0' },
        });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
