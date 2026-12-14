'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Building2, Copy, Loader2, Plus, RefreshCw, ShieldCheck } from 'lucide-react';

type Account = {
  id: string;
  account_number: string;
  account_name: string;
  bank_name: string;
  bank_code: string;
  status: string;
};

const BANKS = [
  { id: 'PROVIDUS', name: 'Providus Bank' },
  { id: '9PSB', name: '9PSB' },
  { id: 'SAFEHAVEN', name: 'SafeHaven MFB' },
  { id: 'BANKLY', name: 'Bankly (Ampersand)' },
  { id: 'PALMPAY', name: 'PalmPay' },
];

export default function BillStackAccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [enabledBanks, setEnabledBanks] = useState<string[]>(['PROVIDUS', '9PSB', 'SAFEHAVEN', 'BANKLY', 'PALMPAY']);
  const [defaultBank, setDefaultBank] = useState('PROVIDUS');
  const [bank, setBank] = useState('9PSB');
  const [bvn, setBvn] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/payments/billstack/accounts', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load your accounts.');
      setAccounts(data.accounts || []);
      const banks = data.enabledBanks || ['PROVIDUS'];
      setEnabledBanks(banks);
      const selectedDefaultBank = data.defaultBank || 'PROVIDUS';
      setDefaultBank(selectedDefaultBank);
      const optionalBanks = BANKS.filter((item) => banks.includes(item.id) && item.id !== selectedDefaultBank);
      setBank((current) => optionalBanks.some((item) => item.id === current) ? current : optionalBanks[0]?.id || current);
    } catch (e: any) {
      setError(e.message || 'Unable to load BillStack accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const createAccount = async () => {
    setCreating(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/payments/billstack/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bank, bvn: bank === 'PALMPAY' ? bvn : undefined }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to generate this account.');
      if (data.virtualAccount?.status === 'pending_kyc') {
        setMessage('Your PalmPay account was created, but BillStack has not completed BVN verification. Enter your BVN and try again to finish verification.');
      } else {
        setMessage(`${data.virtualAccount?.bank_name || bank} account is ready.`);
      }
      setBvn('');
      setAccounts(data.accounts || []);
      await load();
    } catch (e: any) {
      setError(e.message || 'Unable to generate this account.');
    } finally {
      setCreating(false);
    }
  };

  const copy = async (account: Account) => {
    try {
      await navigator.clipboard.writeText(account.account_number);
      setCopied(account.id);
      window.setTimeout(() => setCopied(''), 1800);
    } catch {
      setError('Unable to copy account number. Please copy it manually.');
    }
  };

  const availableBanks = BANKS.filter((item) => enabledBanks.includes(item.id) && item.id !== defaultBank && !accounts.some((account) => account.bank_code === item.id));
  const existing = accounts.map((item) => item.bank_code);
  const selectedExists = existing.includes(bank) || bank === defaultBank;

  return <div className="mx-auto max-w-xl space-y-6 pb-10">
    <Link href="/dashboard/fund" className="inline-flex items-center gap-2 text-sm text-blue-600 hover:underline"><ArrowLeft size={16} /> Back to wallet funding</Link>
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Bank Transfer Accounts</h1>
      <p className="mt-1 text-sm text-slate-500">Transfer to any of your dedicated accounts to fund your Medersub wallet.</p>
    </div>
    <div className="rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-900">
      <div className="flex items-center gap-2 font-semibold"><ShieldCheck size={18} /> Your default funding account</div>
      <p className="mt-1 text-blue-800">Your {BANKS.find((item) => item.id === defaultBank)?.name || defaultBank} account is automatically reserved for you. You can add other enabled banks below.</p>
    </div>
    {loading ? <div className="flex justify-center rounded-xl border bg-white p-8"><Loader2 className="animate-spin text-blue-600" /></div> : accounts.length > 0 ? <div className="space-y-3">
      {accounts.map((account) => <div key={account.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div><div className="flex flex-wrap items-center gap-2"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{account.bank_name}</p>{account.bank_code === defaultBank && <span className="rounded-full bg-blue-50 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-blue-700">Default funding account</span>}</div><p className="mt-1 text-sm font-semibold text-slate-900">{account.account_name}</p></div>
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${account.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{account.status === 'active' ? 'Active' : 'KYC pending'}</span>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="font-mono text-2xl font-bold tracking-wider text-slate-900">{account.account_number}</p>
          <button onClick={() => copy(account)} className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Copy size={15} />{copied === account.id ? 'Copied' : 'Copy'}</button>
        </div>
        <p className="mt-2 text-xs text-slate-500">Use the exact account name and bank shown above when making a transfer.</p>
      </div>)}
    </div> : <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">No BillStack accounts have been generated yet.</div>}

    {availableBanks.length > 0 && <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2"><Plus className="h-5 w-5 text-blue-600" /><h2 className="font-semibold text-slate-900">Add another bank account</h2></div>
      <p className="mt-1 text-sm text-slate-500">Your default account is already ready. You can add each other enabled bank once.</p>
      <label className="mt-4 block text-sm font-medium text-slate-700">Choose bank
        <select value={bank} onChange={(e) => setBank(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-3">
          {availableBanks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      {bank === 'PALMPAY' && <label className="mt-4 block text-sm font-medium text-slate-700">Your BVN
        <input value={bvn} onChange={(e) => setBvn(e.target.value.replace(/\D/g, '').slice(0, 11))} inputMode="numeric" maxLength={11} placeholder="Enter your 11-digit BVN" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-3" />
        <span className="mt-1 block text-xs text-slate-500">BillStack's published PalmPay KYC endpoint currently accepts BVN. Your BVN is sent securely to BillStack and is not saved in Medersub.</span>
      </label>}
      {selectedExists && <p className="mt-3 text-sm text-amber-700">You already have this bank account. Choose another bank type.</p>}
      <button onClick={createAccount} disabled={creating || loading || selectedExists || (bank === 'PALMPAY' && bvn.length !== 11)} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
        {creating ? <Loader2 size={17} className="animate-spin" /> : <Building2 size={17} />} Generate bank account
      </button>
    </div>}
    {message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
    {error && <div className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}<button onClick={load} className="ml-2 inline-flex items-center gap-1 font-semibold underline"><RefreshCw size={13} /> Retry</button></div>}
  </div>;
}
