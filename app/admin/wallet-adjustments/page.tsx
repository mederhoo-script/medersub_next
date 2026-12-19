'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Loader2, RefreshCw, Wallet } from 'lucide-react';

type AdminUser = {
  id: string;
  full_name?: string | null;
  email?: string | null;
  phone?: string | null;
  balance?: number | string | null;
};

type Adjustment = {
  id: string;
  user_id: string;
  type: string;
  amount: number | string;
  status: string;
  reference: string;
  service_type?: string | null;
  created_at: string;
  meta?: { admin_adjustment?: string; note?: string | null; balance_before?: number; balance_after?: number } | null;
  profiles?: { full_name?: string | null; email?: string | null } | null;
};

const money = (value: number | string | null | undefined) => `₦${Number(value || 0).toLocaleString('en-NG')}`;

export default function AdminWalletAdjustmentsPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [records, setRecords] = useState<Adjustment[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [action, setAction] = useState<'credit' | 'debit'>('credit');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);

  const selectedUser = users.find((user) => user.id === selectedUserId) || null;
  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return users;
    return users.filter((user) =>
      [user.full_name, user.email, user.phone].some((value) => String(value || '').toLowerCase().includes(term))
    );
  }, [users, search]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [usersResponse, recordsResponse] = await Promise.all([
        fetch('/api/admin/users', { cache: 'no-store' }),
        fetch('/api/admin/wallet-adjustments', { cache: 'no-store' }),
      ]);
      const [usersData, recordsData] = await Promise.all([usersResponse.json(), recordsResponse.json()]);
      if (!usersResponse.ok) throw new Error(usersData.error || 'Could not load users.');
      if (!recordsResponse.ok) throw new Error(recordsData.error || 'Could not load adjustment records.');
      setUsers(Array.isArray(usersData) ? usersData : []);
      setRecords(Array.isArray(recordsData) ? recordsData : []);
    } catch (err: any) {
      setError(err.message || 'Unable to load wallet adjustment data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const submitAdjustment = (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedUser) {
      setError('Select a user first.');
      return;
    }
    const numericAmount = Number(amount);
    if (!Number.isSafeInteger(numericAmount) || numericAmount <= 0) {
      setError('Enter a valid whole amount in naira.');
      return;
    }
    setError('');
    setShowConfirm(true);
  };

  const confirmAdjustment = async () => {
    if (!selectedUser) return;
    const numericAmount = Number(amount);
    if (!Number.isSafeInteger(numericAmount) || numericAmount <= 0) {
      setShowConfirm(false);
      setError('Enter a valid whole amount in naira.');
      return;
    }
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      const response = await fetch('/api/admin/wallet-adjustments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: selectedUser.id, action, amount: numericAmount, note }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Wallet adjustment failed.');
      setShowConfirm(false);
      setSuccess(`${action === 'credit' ? 'Credit' : 'Deduction'} recorded. New balance: ${money(payload.result?.balance_after)}`);
      setAmount('');
      setNote('');
      await loadData();
    } catch (err: any) {
      setShowConfirm(false);
      setError(err.message || 'Wallet adjustment failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Wallet Adjustments</h1>
          <p className="mt-1 text-sm text-slate-500">Credit or deduct a customer's main wallet with a permanent transaction record.</p>
        </div>
        <button type="button" onClick={loadData} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <form onSubmit={submitAdjustment} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Wallet className="h-5 w-5" /></div>
            <div>
              <h2 className="font-semibold text-slate-900">Adjust customer balance</h2>
              <p className="text-xs text-slate-500">Changes are saved to transaction history.</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button type="button" onClick={() => setAction('credit')} className={`rounded-lg px-3 py-2.5 text-sm font-semibold transition ${action === 'credit' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500'}`}>
              <ArrowDownLeft className="mr-1 inline h-4 w-4" /> Credit
            </button>
            <button type="button" onClick={() => setAction('debit')} className={`rounded-lg px-3 py-2.5 text-sm font-semibold transition ${action === 'debit' ? 'bg-white text-red-700 shadow-sm' : 'text-slate-500'}`}>
              <ArrowUpRight className="mr-1 inline h-4 w-4" /> Deduct
            </button>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Find customer</label>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, email or phone" className="mb-2 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
            <select value={selectedUserId} onChange={(event) => setSelectedUserId(event.target.value)} required className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100">
              <option value="">Select a customer</option>
              {filteredUsers.map((user) => <option key={user.id} value={user.id}>{user.full_name || 'Unnamed user'} · {user.email || user.phone || user.id} · {money(user.balance)}</option>)}
            </select>
            {selectedUser && <div className="mt-3 rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-500">Current main wallet balance</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{money(selectedUser.balance)}</p>
              <p className="mt-1 truncate text-xs text-slate-500">{selectedUser.full_name || 'Unnamed user'} · {selectedUser.email || selectedUser.phone}</p>
            </div>}
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Amount (NGN)</label>
            <input type="number" inputMode="numeric" min="1" step="1" required value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="e.g. 5000" className="w-full rounded-xl border border-slate-200 px-3 py-3 text-lg font-semibold outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Reason / note <span className="font-normal text-slate-400">(optional)</span></label>
            <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} maxLength={300} placeholder="e.g. Manual bank transfer confirmation" className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
          </div>

          {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</p>}
          {success && <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-emerald-700">{success}</p>}

          <button type="submit" disabled={submitting || loading || !selectedUser} className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 ${action === 'credit' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'}`}>
            {submitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Processing...</> : action === 'credit' ? 'Credit wallet' : 'Deduct from wallet'}
          </button>
          <p className="text-xs leading-5 text-slate-400">A deduction cannot take the wallet below zero. Every successful adjustment creates a permanent record visible to the customer.</p>
        </form>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-slate-900">Recent adjustments</h2>
              <p className="text-xs text-slate-500">Latest 100 admin wallet changes</p>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{records.length} records</span>
          </div>
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {loading ? <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-blue-600" /></div> : records.length === 0 ? <p className="px-5 py-10 text-center text-sm text-slate-500">No wallet adjustments yet.</p> : (
              <div className="divide-y divide-slate-100">
                {records.map((record) => {
                  const credit = record.meta?.admin_adjustment === 'credit';
                  return <div key={record.id} className="flex items-start justify-between gap-3 px-4 py-4">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{record.profiles?.full_name || record.profiles?.email || 'Customer'}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{credit ? 'Wallet credit' : 'Wallet deduction'} · {new Date(record.created_at).toLocaleString()}</p>
                      <p className="mt-1 break-all font-mono text-[10px] text-slate-400">{record.reference}</p>
                      {record.meta?.note && <p className="mt-1 text-xs text-slate-500">{record.meta.note}</p>}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={`font-bold ${credit ? 'text-emerald-600' : 'text-red-600'}`}>{credit ? '+' : '-'}{money(record.amount)}</p>
                      <p className="mt-1 text-[10px] capitalize text-slate-400">{record.status}</p>
                    </div>
                  </div>;
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {showConfirm && selectedUser && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget && !submitting) setShowConfirm(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="wallet-adjust-confirm-title" className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl">
            <div className="border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-3">
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${action === 'credit' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                  {action === 'credit' ? <ArrowDownLeft className="h-5 w-5" /> : <ArrowUpRight className="h-5 w-5" />}
                </div>
                <div>
                  <h2 id="wallet-adjust-confirm-title" className="font-semibold">Confirm wallet {action}</h2>
                  <p className="text-xs text-slate-500">Review this adjustment before saving.</p>
                </div>
              </div>
            </div>
            <div className="space-y-3 px-5 py-5">
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Customer</p>
                <p className="mt-1 break-words text-sm font-semibold text-slate-900">{selectedUser.full_name || selectedUser.email || 'Selected customer'}</p>
                {selectedUser.email && <p className="mt-0.5 break-all text-xs text-slate-500">{selectedUser.email}</p>}
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-slate-500">Amount</span>
                <span className="text-xl font-bold tabular-nums">{money(amount)}</span>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                <span className="text-sm text-slate-500">Action</span>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${action === 'credit' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{action === 'credit' ? 'Credit wallet' : 'Deduct from wallet'}</span>
              </div>
              {note.trim() && <div className="border-t border-slate-100 pt-3"><p className="text-xs text-slate-500">Reason / note</p><p className="mt-1 break-words text-sm text-slate-700">{note}</p></div>}
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-4 sm:flex-row sm:justify-end">
              <button type="button" disabled={submitting} onClick={() => setShowConfirm(false)} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
              <button type="button" disabled={submitting} onClick={confirmAdjustment} className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60 ${action === 'credit' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'}`}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? 'Processing...' : 'Confirm adjustment'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
