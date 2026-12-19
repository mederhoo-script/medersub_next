'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CreditCard, X, Loader2, PencilLine } from 'lucide-react';

type AdminUser = {
  id: string;
  email?: string | null;
  full_name?: string | null;
  balance?: number | string | null;
};

export default function AdminWalletAssetsCard({ totalBalance }: { totalBalance: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [selectedUser, setSelectedUser] = useState('');
  const [newBalance, setNewBalance] = useState('');
  const [reason, setReason] = useState('');
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const openEditor = async () => {
    setOpen(true);
    setNotice(null);
    if (users.length) return;
    setLoadingUsers(true);
    try {
      const response = await fetch('/api/admin/users');
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load customers.');
      setUsers(Array.isArray(data) ? data : []);
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : 'Could not load customers.' });
    } finally {
      setLoadingUsers(false);
    }
  };

  const currentUser = users.find(user => user.id === selectedUser);

  const handleSelectUser = (id: string) => {
    setSelectedUser(id);
    const user = users.find(item => item.id === id);
    setNewBalance(user ? Number(user.balance || 0).toFixed(2) : '');
    setNotice(null);
  };

  const saveBalance = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedUser) {
      setNotice({ type: 'error', text: 'Select a customer first.' });
      return;
    }
    const amount = Number(newBalance);
    if (!Number.isFinite(amount) || amount < 0 || Math.round(amount * 100) !== amount * 100) {
      setNotice({ type: 'error', text: 'Enter a valid balance with up to 2 decimal places.' });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch('/api/admin/wallet-balance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: selectedUser, newBalance: amount, reason }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not update wallet balance.');
      setUsers(current => current.map(user => user.id === selectedUser ? { ...user, balance: amount } : user));
      setNotice({ type: 'success', text: 'Wallet balance updated. No customer transaction was created; the edit is in the private admin audit log.' });
      router.refresh();
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : 'Could not update wallet balance.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
        <div className="flex justify-between items-start">
          <div>
            <p className="text-sm font-medium text-gray-500">User Wallet Assets</p>
            <h3 className="text-3xl font-bold text-gray-900 mt-2">
              ₦{totalBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </h3>
          </div>
          <div className="p-3 bg-green-50 rounded-lg text-green-600">
            <CreditCard className="h-6 w-6" />
          </div>
        </div>
        <button type="button" onClick={openEditor} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-xs font-semibold text-green-800 hover:bg-green-100">
          <PencilLine className="h-4 w-4" /> Edit customer wallet balance
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="wallet-balance-title">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 id="wallet-balance-title" className="text-lg font-bold text-slate-900">Set exact wallet balance</h2>
                <p className="mt-1 text-xs text-slate-500">Replace the selected customer's balance with the exact amount. This does not create a customer transaction.</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={saveBalance} className="space-y-4 p-5">
              <div>
                <label htmlFor="wallet-customer" className="mb-1 block text-sm font-medium text-slate-700">Selected customer</label>
                <select id="wallet-customer" value={selectedUser} onChange={event => handleSelectUser(event.target.value)} disabled={loadingUsers || saving} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                  <option value="">Select below</option>
                  {users.map(user => <option key={user.id} value={user.id}>{user.full_name || user.email || user.id}{user.email && user.full_name ? ` — ${user.email}` : ''}</option>)}
                </select>
                {loadingUsers && <p className="mt-1 text-xs text-slate-500">Loading customers...</p>}
                {currentUser && <p className="mt-1 text-xs text-slate-500">Current balance: ₦{Number(currentUser.balance || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>}
              </div>
              <div>
                <label htmlFor="wallet-new-balance" className="mb-1 block text-sm font-medium text-slate-700">New balance (NGN)</label>
                <input id="wallet-new-balance" type="number" min="0" step="0.01" inputMode="decimal" required value={newBalance} onChange={event => setNewBalance(event.target.value)} placeholder="e.g. 1500.00" disabled={!selectedUser || saving} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
              </div>
              <div>
                <label htmlFor="wallet-balance-reason" className="mb-1 block text-sm font-medium text-slate-700">Private admin note (optional)</label>
                <input id="wallet-balance-reason" maxLength={300} value={reason} onChange={event => setReason(event.target.value)} placeholder="Reason for edit" disabled={saving} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
              </div>
              {notice && <div role="status" aria-live="polite" className={`rounded-xl border px-3 py-3 text-sm leading-5 ${notice.type === 'success' ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-800'}`}>{notice.text}</div>}
              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                <button type="button" onClick={() => setOpen(false)} className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">Close</button>
                <button type="submit" disabled={saving || loadingUsers || !selectedUser} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50">
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {saving ? 'Saving balance...' : 'Save new balance'}
                </button>
              </div>
              <p className="text-center text-xs text-slate-500">Edits are kept in a private admin audit log, not the customer's transaction history.</p>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
