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

  return <section className={mode === 'dashboard' ? 'rounded-xl border border-blue-100 bg-white p-3 shadow-sm' : 'space-y-3'}>
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900"><ShieldCheck className="h-4 w-4 text-blue-600" /> Bank transfer</div>
      {mode === 'dashboard' && <Link href="/dashboard/fund" className="shrink-0 text-xs font-semibold text-blue-600 hover:underline">Fund wallet</Link>}
    </div>

    {defaultAccount ? <div className={mode === 'dashboard' ? 'mt-2 flex items-center justify-between gap-2 rounded-lg bg-blue-50 px-3 py-2' : 'mt-2 flex items-center justify-between gap-3 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2'}>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-semibold text-blue-800">{defaultAccount.bank_name} <span className="font-normal text-blue-600">· Default</span></p>
        <p className="truncate text-xs text-slate-600">{defaultAccount.account_name}</p>
        <p className="font-mono text-lg font-bold tracking-wide text-slate-900">{defaultAccount.account_number}</p>
      </div>
      <button type="button" onClick={() => copy(defaultAccount)} className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"><Copy size={13} />{copied === defaultAccount.id ? 'Copied' : 'Copy'}</button>
    </div> : <div className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">Default bank account not generated yet.</div>}

    {mode === 'dashboard' ? null : <>
      {accounts.filter((account) => account.id !== defaultAccount?.id).map((account) => <div key={account.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-slate-600">{account.bank_name}</p>
          <p className="truncate text-xs text-slate-600">{account.account_name}</p>
          <p className="font-mono text-base font-bold text-slate-900">{account.account_number}</p>
        </div>
        <button type="button" onClick={() => copy(account)} className="inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold"><Copy size={13} />{copied === account.id ? 'Copied' : 'Copy'}</button>
      </div>)}
      {availableBanks.length > 0 && <div className="rounded-lg border border-slate-200 p-3">
        <div className="flex items-center gap-1.5"><Plus className="h-4 w-4 text-blue-600" /><h3 className="text-sm font-semibold text-slate-900">Add another bank</h3></div>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <select value={bank} onChange={(e) => setBank(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            {availableBanks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          {bank === 'PALMPAY' && <input value={bvn} onChange={(e) => setBvn(e.target.value.replace(/\\D/g, '').slice(0, 11))} inputMode="numeric" maxLength={11} placeholder="11-digit BVN" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" />}
          <button type="button" onClick={generate} disabled={creating || !bank || (bank === 'PALMPAY' && bvn.length !== 11)} className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
            {creating ? <Loader2 size={15} className="animate-spin" /> : <Building2 size={15} />} Generate
          </button>
        </div>
      </div>}
    </>}

    {message && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{message}</p>}
    {error && <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}<button type="button" onClick={load} className="ml-2 inline-flex items-center gap-1 font-semibold underline"><RefreshCw size={12} />Retry</button></div>}
  </section>;
}
