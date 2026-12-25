import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { requireAdmin } from '@/lib/admin-auth';

export async function GET() {
    try {
        if (!await requireAdmin()) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        const { data: users, error } = await supabaseAdmin
            .from('profiles')
            .select('*, wallets(balance), reward_balance_ngn')
            .order('created_at', { ascending: false });

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        const formattedUsers = users.map((user: any) => ({
            ...user,
            balance: user.wallets?.[0]?.balance || 0,
            rewardBalance: Number(user.reward_balance_ngn || 0)
        }));

        return NextResponse.json(formattedUsers);
    } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

export async function PUT(req: Request) {
    try {
        if (!await requireAdmin()) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        const { id, email, full_name, phone, bvn, nin, role, telegram_id, telegram_username } = await req.json();

        if (!id) return NextResponse.json({ error: 'User ID required' }, { status: 400 });

        // Update Profile
        if (bvn && (!/^\d{11}$/.test(String(bvn)) || String(bvn).length !== 11)) {
            return NextResponse.json({ error: 'BVN must be 11 digits.' }, { status: 400 });
        }

        const { error: profileError } = await supabaseAdmin
            .from('profiles')
            .update({
                email: email || null,
                full_name: full_name || null,
                phone: phone || null,
                bvn: bvn || null,
                nin: nin || null,
                role: role || 'USER',
                telegram_id: telegram_id || null,
                telegram_username: telegram_username || null,
            })
            .eq('id', id);

        if (profileError) return NextResponse.json({ error: profileError.message }, { status: 500 });

        return NextResponse.json({ success: true });
    } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

export async function DELETE(req: Request) {
    try {
        const admin = await requireAdmin();
        if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        const body = await req.json().catch(() => ({}));
        const id = String(body.id || '');
        if (!id) return NextResponse.json({ error: 'User ID required' }, { status: 400 });
        if (id === admin.id) return NextResponse.json({ error: 'You cannot delete your own admin account.' }, { status: 400 });

        const { data: targetProfile, error: targetError } = await supabaseAdmin
            .from('profiles').select('role,email,full_name').eq('id', id).maybeSingle();
        if (targetError) throw targetError;
        if (!targetProfile) return NextResponse.json({ error: 'User not found.' }, { status: 404 });
        if (String(targetProfile.role || '').toLowerCase() === 'admin') {
            return NextResponse.json({ error: 'Admin accounts cannot be deleted from this screen. Change the role first.' }, { status: 403 });
        }

        const { data: accounts, error: accountError } = await supabaseAdmin.from('virtual_accounts')
            .select('id,provider,account_number,bank_name,bank_code')
            .eq('user_id', id);
        if (accountError) throw accountError;
        const accountIds = (accounts || []).map((account) => account.id);
        const confirmedIds = Array.isArray(body.providerClosureAccountIds)
            ? body.providerClosureAccountIds.map(String).sort()
            : [];
        if (accountIds.length && (body.providerClosureConfirmed !== true ||
            JSON.stringify([...accountIds].sort()) !== JSON.stringify(confirmedIds))) {
            return NextResponse.json({
                error: 'This user has virtual accounts. Close/deactivate every account with its provider first, then confirm the exact account IDs before deleting the user.',
                virtualAccounts: accounts,
                providerDeletionLimitations: {
                    billstack: 'No public deletion endpoint is documented; contact BillStack support to request closure.',
                    korapay: 'KoraPay requires a support request for suspension/deletion.',
                    squad: 'No verified customer virtual-account deletion endpoint was found.',
                    billam: 'No deletion endpoint is documented in its published virtual-account API.',
                    inlomax: 'No virtual-account deletion endpoint was found in its published API documentation.'
                }
            }, { status: 409 });
        }

        // Remove all public-schema records owned by this user before deleting Auth.
        // The database function is service_role-only and deletes every UUID user_id row.
        const { data: deletedRows, error: cleanupError } = await supabaseAdmin.rpc('admin_delete_user_owned_data', { p_user_id: id });
        if (cleanupError) throw new Error(`User data cleanup failed: ${cleanupError.message}`);

        const { error: authDeleteError } = await supabaseAdmin.auth.admin.deleteUser(id);
        if (authDeleteError) {
            return NextResponse.json({
                error: `User-owned data was cleaned, but Supabase Auth deletion failed: ${authDeleteError.message}. Do not retry blindly; inspect the Auth user before continuing.`,
                deletedRows
            }, { status: 500 });
        }

        return NextResponse.json({ success: true, deletedRows, externalAccountsConfirmedClosed: accountIds.length });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || 'Failed to delete user and their data.' }, { status: 500 });
    }
}
