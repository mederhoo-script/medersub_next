'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Loader2, Save, ShieldCheck } from 'lucide-react';

const BANKS = [
  { id: 'PROVIDUS', name: 'Providus Bank', description: 'Automatically generated for every user.' },
  { id: '9PSB', name: '9PSB', description: 'Optional additional account.' },
  { id: 'SAFEHAVEN', name: 'SafeHaven MFB', description: 'Optional additional account.' },
  { id: 'BANKLY', name: 'Bankly (Ampersand)', description: 'Optional additional account.' },
  { id: 'PALMPAY', name: 'PalmPay', description: 'Requires BVN using BillStack’s documented KYC endpoint.' },
];

export default function BillStackSettingsPage() {
  const [config, setConfig] = useState({ enabled: false, autoProvidus: true, defaultBank: 'PROVIDUS', enabledBanks: ['PROVIDUS', '9PSB', 'SAFEHAVEN', 'BANKLY', 'PALMPAY'] });
  const [apiKey, setApiKey] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [configured, setConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    fetch('/api/admin/settings/billstack', { cache: 'no-store' }).then(async (res) => {
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to load settings.');
      setConfig(data.config);
      setConfigured(Boolean(data.apiKeyConfigured));
    }).catch((error) => setMessage(error.message)).finally(() => setLoading(false));
  }, []);

  const toggleBank = (id: string, checked: boolean) => {
    setConfig((current) => ({
      ...current,
      enabledBanks: checked ? [...new Set([...current.enabledBanks, id])] : current.enabledBanks.filter((bank) => bank !== id),
    }));
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const response = await fetch('/api/admin/settings/billstack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...config, apiKey: apiKey.trim() || undefined, webhookSecret: webhookSecret.trim() || undefined }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to save BillStack settings.');
      setConfigured(Boolean(data.apiKeyConfigured));
      setApiKey('');
      setWebhookSecret('');
      setMessage('BillStack settings saved securely.');
    } catch (error: any) {
      setMessage(error.message || 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-8 flex justify-center"><Loader2 className="animate-spin" /></div>;

  return <div className="mx-auto max-w-3xl space-y-6">
    <Link href="/admin/settings" className="inline-flex items-center gap-2 text-sm text-blue-600 hover:underline"><ArrowLeft size={16} /> Back to system settings</Link>
    <div>
      <h1 className="text-2xl font-bold text-slate-900">BillStack Virtual Accounts</h1>
      <p className="mt-1 text-sm text-slate-500">Configure dedicated bank accounts and wallet funding without adding BillStack credentials to deployment environment variables.</p>
    </div>
    <form onSubmit={save} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div><h2 className="font-semibold text-slate-900">Connection credentials</h2><p className="text-xs text-slate-500">Credentials are stored in Supabase Vault and never returned to the browser.</p></div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${configured ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{configured ? 'API key saved' : 'Not configured'}</span>
        </div>
        <label className="block text-sm font-medium text-slate-700">BillStack Secret API Key
          <input type="password" autoComplete="new-password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={configured ? 'Leave blank to keep the saved key' : 'Paste BillStack secret API key'} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
        </label>
        <label className="block text-sm font-medium text-slate-700">Webhook signing secret (optional)
          <input type="password" autoComplete="new-password" value={webhookSecret} onChange={(e) => setWebhookSecret(e.target.value)} placeholder="Leave blank to use the API key" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
        </label>
        <p className="text-xs text-slate-500">Webhook URL to register in BillStack: <code className="break-all">https://www.medersub.com.ng/api/payments/billstack/webhook</code></p>
      </section>
      <hr />
      <section className="space-y-4">
        <h2 className="font-semibold text-slate-900">Account generation</h2>
        <label className="flex items-center gap-3 text-sm text-slate-700"><input type="checkbox" checked={config.enabled} onChange={(e) => setConfig({ ...config, enabled: e.target.checked })} className="h-4 w-4" /> Enable BillStack virtual accounts</label>
        <label className="block text-sm font-medium text-slate-700">Default account bank<select value={config.defaultBank || 'PROVIDUS'} onChange={(e) => setConfig({ ...config, defaultBank: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">{BANKS.map((bank) => <option key={bank.id} value={bank.id}>{bank.name}</option>)}</select><span className="mt-1 block text-xs text-slate-500">This bank is automatically generated for each user and shown as their primary funding account.</span></label>
        <label className="flex items-center gap-3 text-sm text-slate-700"><input type="checkbox" checked={config.autoProvidus} onChange={(e) => setConfig({ ...config, autoProvidus: e.target.checked })} className="h-4 w-4" /> Automatically generate the selected default account for users</label>
        <div className="space-y-3">
          {BANKS.map((bank) => <label key={bank.id} className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
            <input type="checkbox" checked={bank.id === 'PROVIDUS' || config.enabledBanks.includes(bank.id)} disabled={bank.id === 'PROVIDUS'} onChange={(e) => toggleBank(bank.id, e.target.checked)} className="mt-1 h-4 w-4" />
            <span><span className="block text-sm font-semibold text-slate-800">{bank.name}</span><span className="block text-xs text-slate-500">{bank.description}</span></span>
          </label>)}
        </div>
      </section>
      <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">{saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Save BillStack settings</button>
      {message && <p className="text-sm text-slate-700">{message}</p>}
    </form>
    <div className="flex items-start gap-3 rounded-xl bg-blue-50 p-4 text-sm text-blue-900"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" /><p>Never paste credentials into chat or source code. Configure them here after the migration has been applied. The selected default bank is automatically provisioned for users. Other enabled banks remain available as additional accounts.</p></div>
  </div>;
}
