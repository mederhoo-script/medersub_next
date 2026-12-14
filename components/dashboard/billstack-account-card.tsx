'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Building2, Copy, Loader2, Plus, RefreshCw, ShieldCheck } from 'lucide-react';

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

export default function BillStackAccountCard({ mode = 'fund' }: { mode?: 'fund' | 'dashboard' }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [enabledBanks, setEnabledBanks] = useState<string[]>([]);
  const [defaultBank, setDefaultBank] = useState('PROVIDUS');
  const [bank, setBank] = useState('');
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
      if (!response.ok) {
        if (response.status === 503) {
          setAccounts([]);
          setEnabledBanks([]);
          return;
        }
        throw new Error(data.error || 'Unable to load your bank accounts.');
      }
      setAccounts(data.accounts || []);
      const banks = data.enabledBanks || ['PROVIDUS'];
      setEnabledBanks(banks);
      const selectedDefault = data.defaultBank || 'PROVIDUS';
      setDefaultBank(selectedDefault);
      const available = BANKS.filter((item) => banks.includes(item.id) && item.id !== selectedDefault && !(data.accounts || []).some((account: Account) => account.bank_code === item.id));
      setBank((current) => available.some((item) => item.id === current) ? current : available[0]?.id || '');
    } catch (e: any) {
      setError(e.message || 'Unable to load your bank accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const availableBanks = BANKS.filter((item) => enabledBanks.includes(item.id) && item.id !== defaultBank && !accounts.some((account) => account.bank_code === item.id));

  const copy = async (account: Account) => {
    try {
      await navigator.clipboard.writeText(account.account_number);
      setCopied(account.id);
      window.setTimeout(() => setCopied(''), 1800);
    } catch {
      setError('Unable to copy account number. Please copy it manually.');
    }
  };

  const generate = async () => {
    if (!bank) return;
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
      setMessage(data.virtualAccount?.status === 'pending_kyc'
        ? 'Your PalmPay account was created, but verification is still pending.'
        : `${data.virtualAccount?.bank_name || bank} account is ready.`);
      setBvn('');
      await load();
    } catch (e: any) {
      setError(e.message || 'Unable to generate this account.');
    } finally {
      setCreating(false);
    }
  };

  if (loading) return <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center text-sm text-slate-500"><Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-blue-600" />Loading your dedicated bank account...</div>;
  if (enabledBanks.length === 0 && accounts.length === 0) return null;

  const defaultAccount = accounts.find((account) => account.bank_code === defaultBank) || accounts[0];

  return <section className={mode === 'dashboard' ? 'rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-5' : 'space-y-4'}>
    <div className="flex items-center justify-between gap-3">
      <div>
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900"><ShieldCheck className="h-4 w-4 text-blue-600" /> Dedicated bank transfer</div>
        <p className="mt-1 text-xs text-slate-500">Transfer to this account to fund your Medersub wallet automatically.</p>
      </div>
      {mode === 'dashboard' && <Link href="/dashboard/fund" className="shrink-0 text-xs font-semibold text-blue-600 hover:underline">Fund wallet</Link>}
    </div>

    {defaultAccount ? <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wide text-blue-800">{defaultAccount.bank_name}</p>
        <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-blue-700">Default account</span>
      </div>
      <p className="mt-2 text-sm font-medium text-slate-700">{defaultAccount.account_name}</p>
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="font-mono text-2xl font-bold tracking-wider text-slate-900">{defaultAccount.account_number}</p>
        <button type="button" onClick={() => copy(defaultAccount)} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"><Copy size={14} />{copied === defaultAccount.id ? 'Copied' : 'Copy'}</button>
      </div>
      <p className="mt-2 text-[11px] text-slate-500">Account name and number must match when making your transfer.</p>
    </div> : <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Your default bank account has not been generated yet. Refresh this section or contact support if it keeps failing.</div>}

    {mode === 'dashboard' ? <div className="mt-3 flex items-center justify-between gap-3">
      <p className="text-xs text-slate-500">{accounts.length} account{accounts.length === 1 ? '' : 's'} available</p>
      <Link href="/dashboard/fund" className="text-xs font-semibold text-blue-600 hover:underline">View funding options →</Link>
    </div> : <>
      {accounts.filter((account) => account.id !== defaultAccount?.id).map((account) => <div key={account.id} className="rounded-xl border border-slate-200 p-4">
        <div className="flex items-center justify-between gap-2"><p className="text-xs font-bold uppercase text-slate-600">{account.bank_name}</p><span className="text-[10px] font-semibold text-slate-500">{account.status === 'active' ? 'Active' : 'KYC pending'}</span></div>
        <p className="mt-1 text-sm text-slate-700">{account.account_name}</p>
        <div className="mt-2 flex items-center justify-between gap-3"><p className="font-mono text-xl font-bold tracking-wide text-slate-900">{account.account_number}</p><button type="button" onClick={() => copy(account)} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-semibold"><Copy size={13} />{copied === account.id ? 'Copied' : 'Copy'}</button></div>
      </div>)}
      {availableBanks.length > 0 && <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2"><Plus className="h-4 w-4 text-blue-600" /><h3 className="text-sm font-semibold text-slate-900">Generate another bank account</h3></div>
        <label className="mt-3 block text-sm font-medium text-slate-700">Choose bank
          <select value={bank} onChange={(e) => setBank(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-3">
            {availableBanks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        {bank === 'PALMPAY' && <label className="mt-3 block text-sm font-medium text-slate-700">BVN
          <input value={bvn} onChange={(e) => setBvn(e.target.value.replace(/\D/g, '').slice(0, 11))} inputMode="numeric" maxLength={11} placeholder="Enter your 11-digit BVN" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-3" />
        </label>}
        <button type="button" onClick={generate} disabled={creating || !bank || (bank === 'PALMPAY' && bvn.length !== 11)} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
          {creating ? <Loader2 size={16} className="animate-spin" /> : <Building2 size={16} />} Generate account
        </button>
      </div>}
    </>}

    {message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
    {error && <div className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}<button type="button" onClick={load} className="ml-2 inline-flex items-center gap-1 font-semibold underline"><RefreshCw size={13} />Retry</button></div>}
  </section>;
}
