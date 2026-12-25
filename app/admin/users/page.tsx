'use client';
import { useState, useEffect } from 'react';
import { Loader2, Search, Edit, FileText, X, Trash2 } from 'lucide-react';
import Link from 'next/link';

type AdminVirtualAccount = {
    id: string;
    provider: string;
    account_number: string;
    account_name?: string | null;
    bank_name?: string | null;
    bank_code?: string | null;
    status?: string | null;
};

type AdminUser = {
    id: string;
    email?: string | null;
    full_name?: string | null;
    phone?: string | null;
    bvn?: string | null;
    nin?: string | null;
    role?: string | null;
    telegram_id?: string | number | null;
    telegram_username?: string | null;
    telegram_linked_at?: string | null;
    balance?: number | string | null;
    created_at: string;
    is_blocked?: boolean | null;
};

export default function AdminUsersPage() {
    const [users, setUsers] = useState<AdminUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [userSort, setUserSort] = useState<'newest' | 'balance-high-to-low' | 'balance-low-to-high'>('newest');
    const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
    const [saving, setSaving] = useState(false);
    const [savingBalance, setSavingBalance] = useState(false);
    const [balanceReason, setBalanceReason] = useState('');
    const [notice, setNotice] = useState<string | null>(null);
    const [userEarnings, setUserEarnings] = useState<any[]>([]);
    const [loadingEarnings, setLoadingEarnings] = useState(false);
    const [earningForm, setEarningForm] = useState({ amount: '', reference: '', note: '' });
    const [earningProcessing, setEarningProcessing] = useState(false);
    const [virtualAccounts, setVirtualAccounts] = useState<AdminVirtualAccount[]>([]);
    const [loadingVirtualAccounts, setLoadingVirtualAccounts] = useState(false);

    useEffect(() => {
        fetchUsers();
    }, []);

    useEffect(() => {
        if (editingUser) fetchUserEarnings(editingUser.id);
        else setUserEarnings([]);
    }, [editingUser?.id]);

    const fetchUsers = async () => {
        try {
            const res = await fetch('/api/admin/users');
            const data = await res.json();
            if (Array.isArray(data)) setUsers(data);
        } catch (error) {
            console.error('Failed to fetch users', error);
        } finally {
            setLoading(false);
        }
    };


    const handleSaveExactBalance = async () => {
        if (!editingUser) return;
        const newBalance = Number(editingUser.balance);
        if (!Number.isFinite(newBalance) || newBalance < 0 || Math.round(newBalance * 100) !== newBalance * 100) {
            setNotice('Enter a valid balance with up to 2 decimal places.');
            return;
        }
        if (!confirm(`Set ${editingUser.full_name || editingUser.email || 'this user'} wallet balance to ₦${newBalance.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}? This replaces the current balance.`)) return;
        setSavingBalance(true);
        setNotice(null);
        try {
            const res = await fetch('/api/admin/wallet-balance', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: editingUser.id, newBalance, reason: balanceReason })
            });
            const payload = await res.json();
            if (!res.ok) throw new Error(payload.error || 'Could not update wallet balance.');
            const updatedBalance = Number(payload.result?.new_balance ?? newBalance);
            setEditingUser(current => current ? { ...current, balance: updatedBalance } : current);
            setUsers(current => current.map(user => user.id === editingUser.id ? { ...user, balance: updatedBalance } : user));
            setBalanceReason('');
            setNotice('Wallet balance updated. No customer transaction was created.');
        } catch (error) {
            setNotice(error instanceof Error ? error.message : 'Could not update wallet balance.');
        } finally {
            setSavingBalance(false);
        }
    };


    const handleUpdateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingUser) return;
        setSaving(true);
        try {
            const res = await fetch('/api/admin/users', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: editingUser.id,
                    email: editingUser.email,
                    full_name: editingUser.full_name,
                    phone: editingUser.phone,
                    bvn: editingUser.bvn,
                    nin: editingUser.nin,
                    role: editingUser.role,
                    telegram_id: editingUser.telegram_id,
                    telegram_username: editingUser.telegram_username
                })
            });
            if (res.ok) {
                setNotice('User updated successfully.');
                setEditingUser(null);
                fetchUsers();
            } else {
                setNotice('Failed to update user.');
            }
        } catch {
            setNotice('Error updating user.');
        } finally {
            setSaving(false);
        }
    };

    const fetchUserVirtualAccounts = async (userId: string) => {
        setLoadingVirtualAccounts(true);
        try {
            const res = await fetch(`/api/admin/users/virtual-accounts?userId=${encodeURIComponent(userId)}`);
            const payload = await res.json();
            if (!res.ok) throw new Error(payload.error || 'Unable to load virtual accounts.');
            setVirtualAccounts(Array.isArray(payload.accounts) ? payload.accounts : []);
        } catch (error) {
            setNotice(error instanceof Error ? error.message : 'Unable to load virtual accounts.');
            setVirtualAccounts([]);
        } finally {
            setLoadingVirtualAccounts(false);
        }
    };

    const handleDeleteVirtualAccount = async (account: AdminVirtualAccount) => {
        const provider = account.provider.toUpperCase();
        const confirmed = confirm(
            `Before removing this account from Medersub, confirm that ${provider} has closed/deactivated it externally.\\n\\n${account.bank_name || ''} · ${account.account_number}\\n\\nBillStack has no documented self-service deletion endpoint; contact BillStack support first. KoraPay also requires support. Continue only after provider closure is confirmed.`
        );
        if (!confirmed) return;
        try {
            const res = await fetch('/api/admin/users/virtual-accounts', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ accountId: account.id, providerClosureConfirmed: true })
            });
            const payload = await res.json();
            if (!res.ok) throw new Error(payload.error || 'Unable to remove virtual account.');
            setVirtualAccounts(current => current.filter(item => item.id !== account.id));
            setNotice('Virtual account record removed from Medersub. Provider closure was confirmed by the admin.');
        } catch (error) {
            setNotice(error instanceof Error ? error.message : 'Unable to remove virtual account.');
        }
    };

    const fetchUserEarnings = async (userId: string) => {
        setLoadingEarnings(true);
        try {
            const res = await fetch(`/api/admin/earnings?userId=${encodeURIComponent(userId)}`);
            const data = await res.json();
            if (Array.isArray(data)) setUserEarnings(data);
            else setUserEarnings([]);
        } catch (err) {
            console.error('Failed to fetch earnings', err);
            setUserEarnings([]);
        } finally {
            setLoadingEarnings(false);
        }
    };

    const handleCreateEarning = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingUser) return;
        setEarningProcessing(true);
        try {
            const res = await fetch('/api/admin/earnings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: editingUser.id, amount: Number(earningForm.amount), reference: earningForm.reference || undefined, note: earningForm.note || undefined })
            });
            const payload = await res.json();
            if (res.ok) {
                setEarningForm({ amount: '', reference: '', note: '' });
                fetchUsers();
                fetchUserEarnings(editingUser.id);
            } else {
                setNotice(payload.error || 'Failed to create earning.');
            }
        } catch (err) {
            setNotice('Error creating earning.');
        } finally {
            setEarningProcessing(false);
        }
    };

    const handleEditEarning = async (tx: any) => {
        const input = prompt('Enter new amount for this earning', String(tx.amount));
        if (input === null) return;
        const newAmount = Number(input);
        if (Number.isNaN(newAmount)) return setNotice('Invalid amount.');
        try {
            const res = await fetch('/api/admin/earnings', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ transactionId: tx.id, amount: newAmount })
            });
            const payload = await res.json();
            if (res.ok) {
                fetchUsers();
                if (editingUser) fetchUserEarnings(editingUser.id);
            } else {
                setNotice(payload.error || 'Failed to update earning.');
            }
        } catch (err) {
            setNotice('Error updating earning.');
        }
    };

    const handleDeleteEarning = async (tx: any) => {
        if (!confirm('Delete this earning and debit the user?')) return;
        try {
            const res = await fetch('/api/admin/earnings', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ transactionId: tx.id })
            });
            const payload = await res.json();
            if (res.ok) {
                fetchUsers();
                if (editingUser) fetchUserEarnings(editingUser.id);
            } else {
                setNotice(payload.error || 'Failed to delete earning.');
            }
        } catch (err) {
            setNotice('Error deleting earning.');
        }
    };

    const getNormalizedRole = (role: string | null | undefined) => String(role || '').toLowerCase();

    const handleDeleteUser = async (user: AdminUser) => {
        try {
            const accountsRes = await fetch(`/api/admin/users/virtual-accounts?userId=${encodeURIComponent(user.id)}`);
            const accountsPayload = await accountsRes.json();
            if (!accountsRes.ok) throw new Error(accountsPayload.error || 'Unable to inspect user virtual accounts.');
            const accounts: AdminVirtualAccount[] = Array.isArray(accountsPayload.accounts) ? accountsPayload.accounts : [];
            const accountSummary = accounts.length
                ? '\\n\\nVirtual accounts that must first be closed with their providers:\\n' + accounts.map(a => `• ${a.provider.toUpperCase()} — ${a.bank_name || a.bank_code || 'Bank'} — ${a.account_number}`).join('\\n')
                : '';
            const providerWarning = accounts.length
                ? '\\n\\nIMPORTANT: This does not call provider deletion APIs. BillStack has no documented delete endpoint, and some providers require support requests. Do not continue until every listed account has actually been closed by its provider.'
                : '';
            if (!confirm(`Permanently delete "${user.full_name || user.email}" and all Medersub data? This cannot be undone.${accountSummary}${providerWarning}`)) return;
            const providerClosureConfirmed = accounts.length > 0;
            if (providerClosureConfirmed && !confirm('Confirm that every listed virtual account has already been closed/deactivated by its provider. Only then will Medersub delete the local records and user data.')) return;
            const res = await fetch('/api/admin/users', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: user.id,
                    providerClosureConfirmed,
                    providerClosureAccountIds: accounts.map(account => account.id)
                })
            });
            const payload = await res.json();
            if (!res.ok) throw new Error(payload.error || 'Unknown error');
            setNotice('User and all Medersub-owned data deleted successfully.');
            setEditingUser(null);
            fetchUsers();
        } catch (error) {
            setNotice(error instanceof Error ? error.message : 'Error deleting user.');
        }
    };

    const normalizedSearch = searchTerm.toLowerCase();
    const filteredUsers = users.filter(u =>
        u.email?.toLowerCase().includes(normalizedSearch) ||
        u.full_name?.toLowerCase().includes(normalizedSearch) ||
        u.phone?.toLowerCase().includes(normalizedSearch) ||
        String(u.telegram_id || '').toLowerCase().includes(normalizedSearch) ||
        String(u.telegram_username || '').toLowerCase().includes(normalizedSearch)
    ).sort((first, second) => {
        if (userSort === 'newest') return new Date(second.created_at).getTime() - new Date(first.created_at).getTime();
        return userSort === 'balance-high-to-low'
            ? Number(second.balance || 0) - Number(first.balance || 0)
            : Number(first.balance || 0) - Number(second.balance || 0);
    });

    return (
        <div className="space-y-6 relative">
            {notice && (
                <div role="status" aria-live="polite" className="fixed left-4 right-4 top-4 z-[200] mx-auto flex max-w-md items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-2xl">
                    <span>{notice}</span>
                    <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notification" className="shrink-0 rounded-md p-1 text-slate-300 hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button>
                </div>
            )}

            <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4">
                <h1 className="text-xl md:text-2xl font-bold text-gray-900">User Management</h1>
                <div className="flex gap-3">
                    <div className="relative flex-1 md:flex-none">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search users..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full md:w-auto pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>
                    <select
                        aria-label="Sort users"
                        value={userSort}
                        onChange={(event) => setUserSort(event.target.value as 'newest' | 'balance-high-to-low' | 'balance-low-to-high')}
                        className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                        <option value="newest">Newest users first</option>
                        <option value="balance-high-to-low">Balance: highest first</option>
                        <option value="balance-low-to-high">Balance: lowest first</option>
                    </select>
                    {/* Manual Add User is complex with Supabase Auth (requires admin API), usually invite only or manual db insert. keeping button as placeholder or for manual funding flow? */}
                </div>
            </div>

            <div className="hidden md:block bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                        <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">User</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Role</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Telegram</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Phone</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Balance</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Reward Balance</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Joined</th>
                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                        {loading ? (
                            <tr>
                                <td colSpan={6} className="px-6 py-8 text-center">
                                    <div className="flex justify-center"><Loader2 className="h-8 w-8 animate-spin text-blue-500" /></div>
                                </td>
                            </tr>
                        ) : filteredUsers.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="px-6 py-8 text-center text-gray-500">
                                    No users found.
                                </td>
                            </tr>
                        ) : (
                            filteredUsers.map((user) => (
                                <tr key={user.id} className="hover:bg-gray-50">
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div className="flex items-center">
                                            <div className="h-10 w-10 flex-shrink-0">
                                                <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold">
                                                    {user.full_name?.charAt(0) || user.email?.charAt(0)}
                                                </div>
                                            </div>
                                            <div className="ml-4">
                                                <div className="text-sm font-medium text-gray-900">{user.full_name || 'N/A'}</div>
                                                <div className="text-sm text-gray-500">{user.email}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getNormalizedRole(user.role) === 'admin' ? 'bg-purple-100 text-purple-800' : 'bg-green-100 text-green-800'}`}>
                                            {user.role}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        {user.telegram_id ? (
                                            <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-blue-100 text-blue-800" title={`Telegram: @${user.telegram_username || user.telegram_id}`}>
                                                @{user.telegram_username || user.telegram_id}
                                            </span>
                                        ) : (
                                            <span className="text-gray-500 text-sm">—</span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{user.phone || '—'}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                        ₦{Number(user.balance || 0).toLocaleString()}
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                        ₦{Number((user as any).rewardBalance || 0).toLocaleString()}
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                        {new Date(user.created_at).toLocaleDateString()}
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium flex justify-end gap-2">
                                        <button
                                            onClick={() => setEditingUser(user)}
                                            className="text-blue-600 hover:text-blue-900 p-1 bg-blue-50 rounded" title="Edit User"
                                        >
                                            <Edit className="h-4 w-4" />
                                        </button>
                                        <Link
                                            href={`/admin/transactions?search=${user.email}`}
                                            className="text-gray-600 hover:text-gray-900 p-1 bg-gray-100 rounded" title="View Transactions"
                                        >
                                            <FileText className="h-4 w-4" />
                                        </Link>
                                        <button
                                            onClick={async () => {
                                                const action = user.is_blocked ? 'UNBLOCK' : 'BLOCK';
                                                if (!confirm(`Are you sure you want to ${action} this user?`)) return;
                                                try {
                                                    await fetch('/api/admin/users/block', {
                                                        method: 'POST', body: JSON.stringify({ userId: user.id, action })
                                                    });
                                                    fetchUsers();
                                                } catch (e) { console.error(e); }
                                            }}
                                            className={`text-xs px-2 py-1 rounded border ${user.is_blocked ? 'text-green-600 border-green-200 bg-green-50' : 'text-red-600 border-red-200 bg-red-50'}`}
                                        >
                                            {user.is_blocked ? 'Unblock' : 'Block'}
                                        </button>
                                        <button
                                            onClick={() => handleDeleteUser(user)}
                                            className="text-red-600 hover:text-red-900 p-1 bg-red-50 rounded" title="Delete User"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            <div className="space-y-4 md:hidden">
                {loading ? (
                    <div className="flex justify-center rounded-xl border border-gray-200 bg-white py-8 shadow-sm">
                        <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
                    </div>
                ) : filteredUsers.length === 0 ? (
                    <div className="rounded-xl border border-gray-200 bg-white px-4 py-8 text-center text-gray-500 shadow-sm">
                        No users found.
                    </div>
                ) : (
                    filteredUsers.map((user) => (
                        <div key={user.id} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex min-w-0 items-center gap-3">
                                    <div className="h-10 w-10 flex-shrink-0 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold">
                                        {user.full_name?.charAt(0) || user.email?.charAt(0)}
                                    </div>
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-semibold text-gray-900">{user.full_name || 'N/A'}</p>
                                        <p className="truncate text-xs text-gray-500">{user.email}</p>
                                    </div>
                                </div>
                                <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${getNormalizedRole(user.role) === 'admin' ? 'bg-purple-100 text-purple-800' : 'bg-green-100 text-green-800'}`}>
                                    {String(user.role || 'user').toUpperCase()}
                                </span>
                            </div>

                            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                                <div>
                                    <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Balance</p>
                                    <p className="font-semibold text-gray-900">₦{Number(user.balance || 0).toLocaleString()}</p>
                                </div>
                                <div>
                                    <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Reward</p>
                                    <p className="font-semibold text-gray-900">₦{Number((user as any).rewardBalance || 0).toLocaleString()}</p>
                                </div>
                                <div>
                                    <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Joined</p>
                                    <p className="font-semibold text-gray-900">{new Date(user.created_at).toLocaleDateString()}</p>
                                </div>
                                <div>
                                    <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Phone</p>
                                    <p className="truncate font-semibold text-gray-900">{user.phone || '—'}</p>
                                </div>
                                <div className="col-span-2">
                                    <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Telegram</p>
                                    <p className="truncate font-semibold text-gray-900">{user.telegram_id ? `@${user.telegram_username || user.telegram_id}` : '—'}</p>
                                </div>
                            </div>

                            <div className="mt-4 grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setEditingUser(user)}
                                    className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                                >
                                    <Edit className="h-4 w-4" />
                                    Edit role
                                </button>
                                <Link
                                    href={`/admin/transactions?search=${user.email}`}
                                    className="flex items-center justify-center gap-2 rounded-lg bg-gray-100 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-200"
                                >
                                    <FileText className="h-4 w-4" />
                                    Transactions
                                </Link>
                                <button
                                    type="button"
                                    onClick={async () => {
                                        const action = user.is_blocked ? 'UNBLOCK' : 'BLOCK';
                                        if (!confirm(`Are you sure you want to ${action} this user?`)) return;
                                        try {
                                            await fetch('/api/admin/users/block', {
                                                method: 'POST', body: JSON.stringify({ userId: user.id, action })
                                            });
                                            fetchUsers();
                                        } catch (e) { console.error(e); }
                                    }}
                                    className={`rounded-lg border px-3 py-2 text-sm font-semibold ${user.is_blocked ? 'border-green-200 bg-green-50 text-green-700' : 'border-red-200 bg-red-50 text-red-700'}`}
                                >
                                    {user.is_blocked ? 'Unblock' : 'Block'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleDeleteUser(user)}
                                    className="flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700"
                                >
                                    <Trash2 className="h-4 w-4" />
                                    Delete
                                </button>
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* Responsive user editor drawer */}
            {editingUser && (
                <div className="fixed inset-0 z-[100] bg-slate-950/50 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="edit-user-title">
                    <div className="pointer-events-auto absolute inset-y-0 right-0 z-[101] flex h-[100dvh] min-h-0 w-full max-w-2xl flex-col bg-slate-50 shadow-2xl">
                            <div className="flex items-start justify-between border-b border-slate-200 bg-white px-5 py-5 sm:px-8">
                                <div className="flex min-w-0 items-center gap-3">
                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-lg font-bold text-blue-700">
                                        {(editingUser.full_name || editingUser.email || '?').charAt(0).toUpperCase()}
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-600">User editor</p>
                                        <h3 id="edit-user-title" className="truncate text-xl font-bold text-slate-900">{editingUser.full_name || 'Unnamed user'}</h3>
                                        <p className="truncate text-sm text-slate-500">{editingUser.email || 'No email address'}</p>
                                    </div>
                                </div>
                                <button type="button" aria-label="Close editor" onClick={() => setEditingUser(null)} className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"><X className="h-5 w-5" /></button>
                            </div>
                            <div className="grid grid-cols-2 gap-3 border-b border-slate-200 bg-white px-5 py-4 sm:px-8">
                                <div className="rounded-2xl bg-blue-50 px-4 py-3">
                                    <p className="text-xs font-medium text-blue-600">Wallet balance</p>
                                    <p className="mt-1 text-lg font-bold text-slate-900">₦{Number(editingUser.balance || 0).toLocaleString()}</p>
                                </div>
                                <div className="rounded-2xl bg-emerald-50 px-4 py-3">
                                    <p className="text-xs font-medium text-emerald-600">Reward balance</p>
                                    <p className="mt-1 text-lg font-bold text-slate-900">₦{Number((editingUser as any).rewardBalance || 0).toLocaleString()}</p>
                                </div>
                            </div>
                            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-8">
                            <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4">
                                <div className="flex items-center justify-between gap-3">
                                    <div>
                                        <h4 className="text-sm font-semibold text-slate-900">Virtual accounts</h4>
                                        <p className="mt-1 text-xs text-slate-500">Close each account with its provider before removing its Medersub record.</p>
                                    </div>
                                    <button type="button" onClick={() => fetchUserVirtualAccounts(editingUser.id)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700">Refresh</button>
                                </div>
                                {loadingVirtualAccounts ? (
                                    <p className="mt-3 text-xs text-slate-500">Loading accounts…</p>
                                ) : virtualAccounts.length === 0 ? (
                                    <p className="mt-3 text-xs text-slate-500">No virtual accounts found for this user.</p>
                                ) : (
                                    <div className="mt-3 space-y-3">
                                        {virtualAccounts.map(account => (
                                            <div key={account.id} className="flex flex-col gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-slate-900">{account.bank_name || account.bank_code || 'Virtual account'} · {account.account_number}</p>
                                                    <p className="text-xs text-slate-500">{account.provider.toUpperCase()} · {account.account_name || '—'} · {account.status || 'unknown'}</p>
                                                </div>
                                                <button type="button" onClick={() => handleDeleteVirtualAccount(account)} className="shrink-0 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">Remove after provider closure</button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                <p className="mt-3 text-[11px] leading-5 text-amber-700">BillStack: contact provider support to close; no public delete endpoint is documented. KoraPay: support request required. This button only removes the local Medersub record after external closure.</p>
                            </section>
                            <form id="user-profile-form" onSubmit={handleUpdateUser} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className="block text-xs font-medium text-gray-700">Full Name</label>
                                    <input
                                        type="text"
                                        value={editingUser.full_name || ''}
                                        onChange={(e) => setEditingUser({ ...editingUser, full_name: e.target.value })}
                                        className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700">Email</label>
                                    <input type="email" value={editingUser.email || ''} onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })} className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700">Phone / WhatsApp</label>
                                    <input type="tel" value={editingUser.phone || ''} onChange={(e) => setEditingUser({ ...editingUser, phone: e.target.value })} className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700">BVN</label>
                                    <input inputMode="numeric" value={editingUser.bvn || ''} onChange={(e) => setEditingUser({ ...editingUser, bvn: e.target.value.replace(/\D/g, '').slice(0, 11) })} className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700">NIN</label>
                                    <input inputMode="numeric" value={editingUser.nin || ''} onChange={(e) => setEditingUser({ ...editingUser, nin: e.target.value.replace(/\D/g, '').slice(0, 11) })} className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700">Telegram ID</label>
                                    <input value={editingUser.telegram_id || ''} onChange={(e) => setEditingUser({ ...editingUser, telegram_id: e.target.value })} className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700">Telegram Username</label>
                                    <input value={editingUser.telegram_username || ''} onChange={(e) => setEditingUser({ ...editingUser, telegram_username: e.target.value })} className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700">Role</label>
                                    <select
                                        value={editingUser.role || 'user'}
                                        onChange={(e) => setEditingUser({ ...editingUser, role: e.target.value })}
                                        className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                                    >
                                        <option value="user">USER</option>
                                        <option value="admin">ADMIN</option>
                                    </select>
                                </div>


                                <div className="sm:col-span-2 rounded-2xl border border-blue-200 bg-blue-50/60 p-4">
                                    <h4 className="text-sm font-semibold text-slate-900">Set exact wallet balance</h4>
                                    <p className="mt-1 text-xs text-slate-600">Replace this customer's balance with the exact amount. This does not create a customer transaction.</p>
                                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                        <div>
                                            <label className="block text-xs font-medium text-slate-700">New balance (NGN)</label>
                                            <input type="number" min="0" step="0.01" value={String(editingUser.balance ?? 0)} onChange={(e) => setEditingUser({ ...editingUser, balance: e.target.value })} className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-medium text-slate-700">Private admin note (optional)</label>
                                            <input value={balanceReason} onChange={(e) => setBalanceReason(e.target.value)} maxLength={300} placeholder="Reason for edit" className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
                                        </div>
                                    </div>
                                    <button type="button" onClick={handleSaveExactBalance} disabled={savingBalance} className="mt-3 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">{savingBalance ? 'Saving balance...' : 'Save new balance'}</button>
                                    <p className="mt-2 text-[11px] text-slate-500">Edits are kept in a private admin audit log, not the customer's transaction history.</p>
                                </div>
                            </form>
                        <div className="mt-8 border-t border-slate-200 pt-6">
                            <h4 className="text-sm font-medium mb-2">User Earnings</h4>

                            <form onSubmit={handleCreateEarning} className="grid grid-cols-1 gap-2 rounded-2xl border border-slate-200 bg-white p-3 sm:grid-cols-3 sm:items-end">
                                <input placeholder="Amount" type="number" value={earningForm.amount} onChange={(e) => setEarningForm({ ...earningForm, amount: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
                                <input placeholder="Reference" value={earningForm.reference} onChange={(e) => setEarningForm({ ...earningForm, reference: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
                                <div className="col-span-1 sm:col-span-1 flex gap-2">
                                    <input placeholder="Note" value={earningForm.note} onChange={(e) => setEarningForm({ ...earningForm, note: e.target.value })} className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
                                    <button type="submit" disabled={earningProcessing} className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                                        {earningProcessing ? '...' : 'Credit'}
                                    </button>
                                </div>
                            </form>

                            <div className="mt-3">
                                {loadingEarnings ? (
                                    <div className="text-center text-xs text-gray-500">Loading...</div>
                                ) : userEarnings.length === 0 ? (
                                    <div className="text-xs text-gray-500">No earnings.</div>
                                ) : (
                                    <ul className="space-y-1 text-sm">
                                        {userEarnings.map((tx) => (
                                            <li key={tx.id} className="flex items-center justify-between bg-gray-50 p-2 rounded">
                                                <div>
                                                    <div className="font-medium">{tx.reference}</div>
                                                    <div className="text-xs text-gray-500">₦{Number(tx.amount).toLocaleString()} • {new Date(tx.created_at).toLocaleString()}</div>
                                                </div>
                                                <div className="flex gap-2">
                                                    <button onClick={() => handleEditEarning(tx)} className="px-2 py-1 bg-yellow-50 text-yellow-700 rounded text-xs">Edit</button>
                                                    <button onClick={() => handleDeleteEarning(tx)} className="px-2 py-1 bg-red-50 text-red-700 rounded text-xs">Delete</button>
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        </div>
                        </div>
                        <div className="flex shrink-0 gap-3 border-t border-slate-200 bg-white px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-8">
                            <button type="button" onClick={() => setEditingUser(null)} className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
                            <button type="submit" form="user-profile-form" disabled={saving} className="flex-1 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                                {saving ? 'Saving...' : 'Save changes'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
