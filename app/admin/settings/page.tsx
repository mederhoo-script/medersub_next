'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Loader2, Save } from 'lucide-react';

export default function SettingsPage() {
    const [config, setConfig] = useState<any>({ markup: 0, maintenance: false, squad_deposit_fee: 0 });
    const [activeProvider, setActiveProvider] = useState<'monnify' | 'korapay' | 'squad' | 'none'>('monnify');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [profitData, setProfitData] = useState<any | null>(null);
    const [billamWallet, setBillamWallet] = useState<any | null>(null);
    const [billamWalletLoading, setBillamWalletLoading] = useState(false);
    const [vtuConfig, setVtuConfig] = useState({
        globalProvider: 'inlomax',
        enabledProviders: ['inlomax'] as string[],
        routes: {} as Record<string, Record<string, string[]>>,
        providerProfit: {} as Record<string, number>,
        providerAirtimeProfit: {} as Record<string, number>,
        providerDataProfit: {} as Record<string, Record<string, Record<string, number>>>,
    });

    const providerDataProfitBuckets = [
        ['under_1gb', 'Below 1GB', '0–0.9GB'],
        ['exactly_1gb', 'Exactly 1GB', '1GB plans only'],
        ['between_1_2gb', 'Above 1GB to below 2GB', '1.01–1.99GB'],
        ['exactly_2gb', 'Exactly 2GB', '2GB plans only'],
        ['between_2_3gb', 'Above 2GB to below 3GB', '2.01–2.99GB'],
        ['three_gb_plus', '3GB and above', '3GB+'],
    ] as const;
    const generalProfitBuckets: [string, string][] = [
        ['under_1gb', 'Below 1GB (0–0.9GB)'],
        ...Array.from({ length: 10 }, (_, index): [string, string][] => {
            const size = index + 1;
            return size === 10
                ? [[`exactly_${size}gb`, `Exactly ${size}GB`]]
                : [[`exactly_${size}gb`, `Exactly ${size}GB`], [`between_${size}_${size + 1}gb`, `${size}.1–${size}.9GB`]];
        }).flat(),
        ['over_10gb', 'Above 10GB'],
    ];
    const legacyProfitBucket = (bucket: string) => {
        if (bucket === 'under_1gb') return 'up_to_1gb';
        if (bucket === 'over_10gb') return 'over_10gb';
        const match = bucket.match(/(?:between_\d+_|exactly_)(\d+)/);
        const upper = Number(match?.[1] || 1);
        return upper <= 3 ? 'up_to_3gb' : upper <= 5 ? 'up_to_5gb' : 'up_to_10gb';
    };
    const profitFallback = (bucket: string) => {
        const legacy = legacyProfitBucket(bucket);
        return legacy === 'up_to_1gb' ? 10 : legacy === 'up_to_3gb' ? 20 : legacy === 'up_to_5gb' ? 30 : legacy === 'up_to_10gb' ? 50 : 100;
    };
    const getProfitValue = (source: Record<string, any>, prefix: string, bucket: string) =>
        source[`${prefix}_${bucket}`] ?? source[`${prefix}_${legacyProfitBucket(bucket)}`] ?? profitFallback(bucket);
    const expandLegacyProfitSettings = (source: Record<string, any>) => {
        const expanded = { ...source };
        for (const [bucket] of generalProfitBuckets) {
            const websiteKey = `data_profit_${bucket}`;
            const publicApiKey = `public_api_data_profit_${bucket}`;
            if (expanded[websiteKey] === undefined) expanded[websiteKey] = getProfitValue(expanded, 'data_profit', bucket);
            if (expanded[publicApiKey] === undefined) expanded[publicApiKey] = getProfitValue(expanded, 'public_api_data_profit', bucket);
        }
        for (const settingKey of ['data_profit_by_network', 'public_api_data_profit_by_network']) {
            const networks = expanded[settingKey] || {};
            const migrated: Record<string, Record<string, number | string>> = {};
            for (const [network, values] of Object.entries(networks) as [string, Record<string, number | string>][]) {
                migrated[network] = { ...values };
                for (const [bucket] of generalProfitBuckets) {
                    if (migrated[network][bucket] === undefined) {
                        const legacy = legacyProfitBucket(bucket);
                        if (migrated[network][legacy] !== undefined) migrated[network][bucket] = migrated[network][legacy];
                    }
                }
            }
            expanded[settingKey] = migrated;
        }
        return expanded;
    };
    const networkProfitNetworks = ['MTN', 'AIRTEL', 'GLO', 'T2MOBILE'];

    useEffect(() => {
        const fetchSettings = async () => {
            try {
                const res = await fetch('/api/admin/settings');
                const ct = res.headers.get('content-type') || '';
                if (!res.ok) {
                    const text = await res.text();
                    console.error('Settings fetch failed', res.status, text);
                } else if (ct.includes('application/json')) {
                    const data = await res.json();
                    if (data.general) setConfig(expandLegacyProfitSettings({ markup: 0, maintenance: false, squad_deposit_fee: 0, ...data.general }));
                    if (data.payment_provider) {
                        let savedProvider = String(data.payment_provider).toLowerCase();
                        try {
                            const parsed = JSON.parse(savedProvider);
                            if (typeof parsed === 'string') savedProvider = parsed.toLowerCase();
                        } catch { /* Stored value may already be plain text. */ }
                        setActiveProvider(savedProvider === 'korapay' ? 'korapay' : savedProvider === 'squad' ? 'squad' : savedProvider === 'none' || savedProvider === 'manual' ? 'none' : 'monnify');
                    }
                    if (data.vtu_provider_config) setVtuConfig({
                        globalProvider: ['inlomax', 'smeapi', 'billam'].includes(data.vtu_provider_config.globalProvider) ? data.vtu_provider_config.globalProvider : 'inlomax',
                        enabledProviders: ['inlomax', ...['smeapi', 'billam'].filter((provider) => Array.isArray(data.vtu_provider_config.enabledProviders) && data.vtu_provider_config.enabledProviders.includes(provider))],
                        routes: Object.fromEntries(Object.entries(data.vtu_provider_config.routes || {}).map(([type, entries]: [string, any]) => [type, Object.fromEntries(Object.entries(entries || {}).map(([network, providers]) => [network, (Array.isArray(providers) ? providers : [providers]).filter(Boolean)]))])),
                        providerProfit: data.vtu_provider_config.providerProfit || {},
                        providerAirtimeProfit: data.vtu_provider_config.providerAirtimeProfit || data.vtu_provider_config.providerProfit || {},
                        providerDataProfit: data.vtu_provider_config.providerDataProfit || {},
                    });
                } else {
                    const text = await res.text();
                    console.error('Settings returned non-JSON response', text);
                }
            } catch (err) {
                console.error('Failed to fetch settings', err);
            } finally {
                setLoading(false);
            }
        };
        fetchSettings();
        const fetchBillamWallet = async () => {
            setBillamWalletLoading(true);
            try { const response = await fetch('/api/admin/billam-wallet', { cache: 'no-store' }); const data = await response.json(); setBillamWallet(response.ok && data.status === 'success' ? data.data : { error: data.message || 'Wallet unavailable' }); }
            catch { setBillamWallet({ error: 'Wallet unavailable' }); }
            finally { setBillamWalletLoading(false); }
        };
        fetchBillamWallet();

        const fetchProfits = async () => {
            try {
                const r = await fetch('/api/admin/profit');
                const ct = r.headers.get('content-type') || '';
                if (!r.ok) {
                    const text = await r.text();
                    console.error('Profit fetch failed', r.status, text);
                    return;
                }
                if (ct.includes('application/json')) {
                    const j = await r.json();
                    setProfitData(j);
                } else {
                    const text = await r.text();
                    console.error('Profit returned non-JSON response', text);
                }
            } catch (e) {
                console.error('Failed to load profits', e);
            }
        };
        fetchProfits();
    }, []);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const [generalRes, providerRes, vtuRes] = await Promise.all([
                fetch('/api/admin/settings', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ key: 'general', value: config })
                }),
                fetch('/api/admin/settings', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ key: 'payment_provider', value: activeProvider })
                })
                , fetch('/api/admin/settings', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ key: 'vtu_provider_config', value: vtuConfig })
                })
            ]);

            const failedGeneral = !generalRes.ok;
            const failedProvider = !providerRes.ok;
            const failedVtu = !vtuRes.ok;

            if (failedGeneral || failedProvider || failedVtu) {
                const text = await Promise.all([generalRes.text().catch(() => ''), providerRes.text().catch(() => ''), vtuRes.text().catch(() => '')]);
                console.error('Save settings failed', text);
                alert('Failed to save settings');
                return;
            }

            const res = generalRes;
            if (!res.ok) {
                const text = await res.text();
                console.error('Save settings failed', res.status, text);
                alert('Failed to save settings');
            } else {
                const ct = res.headers.get('content-type') || '';
                if (ct.includes('application/json')) {
                    const json = await res.json();
                    if (json?.success) alert('Settings Saved!');
                    else alert('Settings Saved (unexpected response)');
                } else {
                    alert('Settings Saved');
                }
            }
        } catch (error) {
            alert('Failed to save settings');
        } finally {
            setSaving(false);
        }
    };

    const changeGlobalVtuProvider = (provider: string) => setVtuConfig((current) => ({ ...current, globalProvider: provider }));
    const toggleNetworkProvider = (type: string, network: string, provider: string, checked: boolean) => {
        setVtuConfig((current) => {
            const currentProviders = current.routes[type]?.[network] || [current.globalProvider];
            const nextProviders = checked
                ? [...new Set([...currentProviders, provider])]
                : currentProviders.filter((item) => item !== provider);
            const safeProviders = nextProviders.length ? nextProviders : ['inlomax'];
            return { ...current, routes: { ...current.routes, [type]: { ...(current.routes[type] || {}), [network]: safeProviders } } };
        });
    };

    if (loading) return <div className="flex justify-center p-10"><Loader2 className="animate-spin" /></div>;

    const dailyList = Array.isArray(profitData?.days) ? profitData.days : [];
    const mondayToSundayList = Array.isArray(profitData?.mondayToSunday?.days) ? profitData.mondayToSunday.days : [];
    const maxMondayToSundayProfit = Math.max(...mondayToSundayList.map((entry: any) => Number(entry?.profit || 0)), 0) || 1;
    const maxDailyProfit = Math.max(...dailyList.map((entry: any) => Number(entry?.profit || 0)), 0) || 1;

    return (
        <div className="mx-auto max-w-5xl space-y-6 pb-10">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div><h1 className="text-2xl font-bold tracking-tight text-gray-950">System Settings</h1><p className="mt-1 text-sm text-gray-500">Manage pricing, suppliers, payments and platform controls.</p></div>
                <Link href="/dashboard" className="inline-flex w-fit items-center justify-center rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700">Open User Panel</Link>
            </div>

            <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <div className="flex items-center justify-between gap-3">
                    <div>
                        <p className="text-sm font-semibold text-emerald-900">Billam API Wallet</p>
                        <p className="mt-1 text-xs text-emerald-700">Available supplier balance · live from Billam</p>
                        <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-950">{billamWalletLoading ? 'Loading…' : billamWallet?.available !== undefined ? billamWallet.available.toLocaleString('en-NG', { style: 'currency', currency: 'NGN' }) : 'Unavailable'}</p>
                        {billamWallet?.held !== undefined && <p className="mt-1 text-xs text-emerald-800">Held: ₦{Number(billamWallet.held).toLocaleString('en-NG', { minimumFractionDigits: 2 })} · Status: {billamWallet.status}</p>}
                        {billamWallet?.error && <p className="mt-1 text-xs text-red-700">{billamWallet.error}</p>}
                    </div>
                    <button type="button" onClick={async () => { setBillamWalletLoading(true); try { const response = await fetch('/api/admin/billam-wallet', { cache: 'no-store' }); const data = await response.json(); setBillamWallet(response.ok && data.status === 'success' ? data.data : { error: data.message || 'Wallet unavailable' }); } catch { setBillamWallet({ error: 'Wallet unavailable' }); } finally { setBillamWalletLoading(false); } }} className="rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-900">Refresh</button>
                </div>
            </div>
            <Link href="/admin/settings/billstack" className="mb-6 flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 p-4 text-blue-900 hover:bg-blue-100">
                <span><strong className="block">BillStack Virtual Accounts</strong><span className="text-sm text-blue-700">Configure API credentials, automatic Providus accounts and supported banks.</span></span>
                <span className="text-sm font-semibold">Configure →</span>
            </Link>



            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                <form onSubmit={handleSave} className="space-y-6">

                    <div>
                        <h3 className="text-lg font-medium text-gray-900 mb-4">Pricing Configuration</h3>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                            Other services markup (₦)
                            <span className="text-gray-400 font-normal ml-2">Used for cable, electricity and recharge PIN purchases</span>
                        </label>
                        <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">₦</span>
                            <input
                                type="number"
                                value={config.markup || 0}
                                onChange={(e) => setConfig({ ...config, markup: Number(e.target.value) })}
                                className="pl-8 pr-4 py-2 border border-gray-200 rounded-lg w-full focus:ring-2 focus:ring-blue-500"
                            />
                        </div>
                    </div>

                    <details className="group rounded-2xl border border-slate-200 bg-white" >
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-4 hover:bg-slate-50">
                            <span><span className="block text-sm font-semibold text-slate-900">User announcement</span><span className="mt-1 block text-xs text-slate-500">Publish or update the message shown to customers.</span></span>
                            <span className="shrink-0 rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 group-open:hidden">Configure</span>
                            <span className="hidden shrink-0 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-medium text-violet-700 group-open:inline-flex">Expanded</span>
                        </summary>
                        <div className="space-y-5 border-t border-slate-100 p-4 sm:p-5">
<div className="border-t border-gray-100 pt-6">
                        <h3 className="mb-2 text-lg font-medium text-gray-900">User announcement popup</h3>
                        <p className="mb-4 text-sm text-gray-500">Publish an important message that appears once for users. Increase the version whenever you want a dismissed announcement to appear again.</p>
                        <div className="space-y-3">
                            <label className="flex items-center gap-3 text-sm font-medium text-gray-700">
                                <input type="checkbox" checked={config.announcement?.enabled === true} onChange={(e) => setConfig({ ...config, announcement: { ...(config.announcement || {}), enabled: e.target.checked } })} className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
                                Show announcement to users
                            </label>
                            <label className="block text-sm font-medium text-gray-700">Title
                                <input type="text" maxLength={80} value={config.announcement?.title || ''} onChange={(e) => setConfig({ ...config, announcement: { ...(config.announcement || {}), title: e.target.value } })} placeholder="Scheduled maintenance" className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 focus:ring-2 focus:ring-blue-500" />
                            </label>
                            <label className="block text-sm font-medium text-gray-700">Message
                                <textarea maxLength={500} rows={4} value={config.announcement?.message || ''} onChange={(e) => setConfig({ ...config, announcement: { ...(config.announcement || {}), message: e.target.value } })} placeholder="Tell users what they need to know..." className="mt-1 w-full resize-y rounded-lg border border-gray-200 px-3 py-2 focus:ring-2 focus:ring-blue-500" />
                            </label>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <label className="block text-sm font-medium text-gray-700">Button label (optional)
                                    <input type="text" maxLength={32} value={config.announcement?.actionLabel || ''} onChange={(e) => setConfig({ ...config, announcement: { ...(config.announcement || {}), actionLabel: e.target.value } })} placeholder="Read more" className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 focus:ring-2 focus:ring-blue-500" />
                                </label>
                                <label className="block text-sm font-medium text-gray-700">Button URL (optional)
                                    <input type="url" value={config.announcement?.actionUrl || ''} onChange={(e) => setConfig({ ...config, announcement: { ...(config.announcement || {}), actionUrl: e.target.value } })} placeholder="https://..." className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 focus:ring-2 focus:ring-blue-500" />
                                </label>
                            </div>
                            <label className="block text-sm font-medium text-gray-700">Announcement version
                                <input type="text" maxLength={40} value={config.announcement?.version || '1'} onChange={(e) => setConfig({ ...config, announcement: { ...(config.announcement || {}), version: e.target.value } })} placeholder="1" className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 focus:ring-2 focus:ring-blue-500" />
                            </label>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <label className="block text-sm font-medium text-gray-700">Display frequency
                                    <select value={config.announcement?.displayMode || 'once'} onChange={(e) => setConfig({ ...config, announcement: { ...(config.announcement || {}), displayMode: e.target.value } })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 focus:ring-2 focus:ring-blue-500">
                                        <option value="once">Once per version</option>
                                        <option value="every_visit">Every visit</option>
                                    </select>
                                </label>
                                <label className="block text-sm font-medium text-gray-700">Target page (optional)
                                    <select value={config.announcement?.targetPath || ''} onChange={(e) => setConfig({ ...config, announcement: { ...(config.announcement || {}), targetPath: e.target.value } })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 focus:ring-2 focus:ring-blue-500">
                                        <option value="">All dashboard pages</option>
                                        <option value="/dashboard">Dashboard home</option>
                                        <option value="/dashboard/data">Data</option>
                                        <option value="/dashboard/airtime">Airtime</option>
                                        <option value="/dashboard/cable">Cable TV</option>
                                        <option value="/dashboard/electricity">Electricity</option>
                                        <option value="/dashboard/history">History</option>
                                    </select>
                                </label>
                            </div>
                        </div>
                    </div>

                    
                        </div>
                    </details>
                    
<details className="group rounded-2xl border border-slate-200 bg-white" open>
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-4 hover:bg-slate-50">
                            <span><span className="block text-sm font-semibold text-slate-900">Website data pricing</span><span className="mt-1 block text-xs text-slate-500">Default margins, network overrides and exam PIN profit for website purchases.</span></span>
                            <span className="shrink-0 rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 group-open:hidden">Configure</span>
                            <span className="hidden shrink-0 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-medium text-violet-700 group-open:inline-flex">Expanded</span>
                        </summary>
                        <div className="space-y-5 border-t border-slate-100 p-4 sm:p-5">
<div className="pt-6 border-t border-gray-100">
                        <h3 className="text-lg font-medium text-gray-900 mb-2">Data plan profit (₦)</h3>
                        <p className="mb-4 text-sm text-gray-500">These amounts replace the previous hard-coded data-plan profits for website purchases.</p>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {generalProfitBuckets.map(([bucket, label]) => {
                                const key = `data_profit_${bucket}`;
                                return (
                                    <label key={key} className="block text-sm font-medium text-gray-700">
                                        {label}
                                        <input type="number" min="0" step="0.01" value={getProfitValue(config, 'data_profit', bucket)} onChange={(e) => setConfig({ ...config, [key]: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 focus:ring-2 focus:ring-blue-500" />
                                    </label>
                                );
                            })}
                        </div>
                    </div>

                    <div className="pt-6 border-t border-gray-100">
                        <h3 className="text-lg font-medium text-gray-900 mb-2">Network-specific data profit overrides</h3>
                        <p className="mb-4 text-sm text-gray-500">Set distinct profit values for each network and data size. Leave a field at 0 to inherit the global tier value.</p>
                        <div className="space-y-4">
                            {networkProfitNetworks.map((network) => (
                                <div key={network} className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                                    <h4 className="mb-3 text-sm font-semibold text-gray-800">{network}</h4>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        {generalProfitBuckets.map(([bucket, label]) => (
                                            <label key={`${network}-${bucket}`} className="block text-xs font-medium text-gray-700">
                                                {label}
                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="0.01"
                                                    value={Number(config.data_profit_by_network?.[network]?.[bucket] ?? config.data_profit_by_network?.[network]?.[legacyProfitBucket(bucket)] ?? 0)}
                                                    onChange={(e) => {
                                                        const value = e.target.value === '' ? 0 : Number(e.target.value);
                                                        const nextByNetwork = { ...(config.data_profit_by_network || {}) };
                                                        const networkSettings = { ...(nextByNetwork[network] || {}) };
                                                        if (value === 0) {
                                                            delete networkSettings[bucket];
                                                        } else {
                                                            networkSettings[bucket] = value;
                                                        }
                                                        if (Object.keys(networkSettings).length === 0) {
                                                            delete nextByNetwork[network];
                                                        } else {
                                                            nextByNetwork[network] = networkSettings;
                                                        }
                                                        setConfig({ ...config, data_profit_by_network: nextByNetwork });
                                                    }}
                                                    className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 focus:ring-2 focus:ring-blue-500"
                                                />
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="pt-6 border-t border-gray-100">
                        <h3 className="text-lg font-medium text-gray-900 mb-2">Education profit (₦)</h3>
                        <label className="block text-sm font-medium text-gray-700">Profit per exam PIN
                            <input type="number" min="0" step="0.01" value={config.education_profit_per_pin ?? 20} onChange={(e) => setConfig({ ...config, education_profit_per_pin: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 focus:ring-2 focus:ring-blue-500" />
                        </label>
                    </div>

                    
                        </div>
                    </details>
                    
<details className="group rounded-2xl border border-slate-200 bg-white" >
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-4 hover:bg-slate-50">
                            <span><span className="block text-sm font-semibold text-slate-900">Public API pricing</span><span className="mt-1 block text-xs text-slate-500">Independent margins returned by /api/v1/services.</span></span>
                            <span className="shrink-0 rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 group-open:hidden">Configure</span>
                            <span className="hidden shrink-0 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-medium text-violet-700 group-open:inline-flex">Expanded</span>
                        </summary>
                        <div className="space-y-5 border-t border-slate-100 p-4 sm:p-5">
<div className="pt-6 border-t border-gray-100">
                        <h3 className="text-lg font-medium text-gray-900 mb-4">Public API pricing</h3>
                        <p className="mb-4 text-sm text-gray-500">These independent profits are added to data and education prices returned by <code>/api/v1/services</code>.</p>
                        <h4 className="mb-2 text-sm font-medium text-gray-700">Data plan profit (₦)</h4>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {generalProfitBuckets.map(([bucket, label]) => {
                                const key = `public_api_data_profit_${bucket}`;
                                return (
                                    <label key={key} className="block text-sm font-medium text-gray-700">
                                        {label}
                                        <input type="number" min="0" step="0.01" value={getProfitValue(config, 'public_api_data_profit', bucket)} onChange={(e) => setConfig({ ...config, [key]: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 focus:ring-2 focus:ring-blue-500" />
                                    </label>
                                );
                            })}
                        </div>
                        <label className="mt-4 block text-sm font-medium text-gray-700">Education profit per exam PIN (₦)
                            <input type="number" min="0" step="0.01" value={config.public_api_education_profit_per_pin ?? 20} onChange={(e) => setConfig({ ...config, public_api_education_profit_per_pin: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 focus:ring-2 focus:ring-blue-500" />
                        </label>
                        <div className="mt-6 rounded-xl border border-violet-100 bg-violet-50/50 p-4">
                            <h4 className="text-sm font-semibold text-gray-900">Other API service pricing</h4>
                            <p className="mt-1 text-xs leading-5 text-gray-600">These channel-level values affect API purchases only. Supplier-specific profit settings still apply; Billam airtime uses its live customer discount rate.</p>
                            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <label className="block text-sm font-medium text-gray-700">Airtime extra markup (₦)
                                    <input type="number" min="0" step="0.01" value={config.public_api_airtime_markup ?? 0} onChange={(e) => setConfig({ ...config, public_api_airtime_markup: Math.max(0, Number(e.target.value) || 0) })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" />
                                </label>
                                <label className="block text-sm font-medium text-gray-700">Cable markup (₦)
                                    <input type="number" min="0" step="0.01" value={config.public_api_cable_markup ?? 0} onChange={(e) => setConfig({ ...config, public_api_cable_markup: Math.max(0, Number(e.target.value) || 0) })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" />
                                </label>
                                <label className="block text-sm font-medium text-gray-700">Recharge PIN extra profit per PIN (₦)
                                    <input type="number" min="0" step="0.01" value={config.public_api_recharge_pin_markup ?? 0} onChange={(e) => setConfig({ ...config, public_api_recharge_pin_markup: Math.max(0, Number(e.target.value) || 0) })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" />
                                </label>
                                <label className="block text-sm font-medium text-gray-700">Electricity markup (₦)
                                    <input type="number" min="0" step="0.01" value={config.public_api_electricity_markup ?? 0} onChange={(e) => setConfig({ ...config, public_api_electricity_markup: Math.max(0, Number(e.target.value) || 0) })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" />
                                </label>
                                <label className="block text-sm font-medium text-gray-700">Electricity discount (%)
                                    <input type="number" min="0" max="100" step="0.01" value={config.public_api_electricity_discount_percent ?? 0.5} onChange={(e) => setConfig({ ...config, public_api_electricity_discount_percent: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" />
                                </label>
                                <label className="block text-sm font-medium text-gray-700">Airtime discount · MTN/Airtel (%)
                                    <input type="number" min="0" max="100" step="0.01" value={config.public_api_airtime_discount_mtn_airtel_percent ?? 1} onChange={(e) => setConfig({ ...config, public_api_airtime_discount_mtn_airtel_percent: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" />
                                </label>
                                <label className="block text-sm font-medium text-gray-700">Airtime discount · Glo/T2 (%)
                                    <input type="number" min="0" max="100" step="0.01" value={config.public_api_airtime_discount_other_percent ?? 2} onChange={(e) => setConfig({ ...config, public_api_airtime_discount_other_percent: Math.min(100, Math.max(0, Number(e.target.value) || 0))} )} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" />
                                </label>
                            </div>
                        </div>
                        <div className="mt-6 border-t border-gray-100 pt-6">
                            <h4 className="mb-2 text-sm font-medium text-gray-700">Network-specific data profit overrides</h4>
                            <p className="mb-4 text-sm text-gray-500">Set distinct profit values for each network and data size returned by <code>/api/v1/services</code>. Leave a field at 0 to inherit the public API global tier value.</p>
                            <div className="space-y-4">
                                {networkProfitNetworks.map((network) => (
                                    <div key={`public-${network}`} className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                                        <h5 className="mb-3 text-sm font-semibold text-gray-800">{network}</h5>
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                            {generalProfitBuckets.map(([bucket, label]) => (
                                                <label key={`public-${network}-${bucket}`} className="block text-xs font-medium text-gray-700">
                                                    {label}
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        step="0.01"
                                                        value={Number(config.public_api_data_profit_by_network?.[network]?.[bucket] ?? config.public_api_data_profit_by_network?.[network]?.[legacyProfitBucket(bucket)] ?? 0)}
                                                        onChange={(e) => {
                                                            const value = e.target.value === '' ? 0 : Number(e.target.value);
                                                            const nextByNetwork = { ...(config.public_api_data_profit_by_network || {}) };
                                                            const networkSettings = { ...(nextByNetwork[network] || {}) };
                                                            if (value === 0) delete networkSettings[bucket];
                                                            else networkSettings[bucket] = value;
                                                            if (Object.keys(networkSettings).length === 0) delete nextByNetwork[network];
                                                            else nextByNetwork[network] = networkSettings;
                                                            setConfig({ ...config, public_api_data_profit_by_network: nextByNetwork });
                                                        }}
                                                        className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 focus:ring-2 focus:ring-blue-500"
                                                    />
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    
                        </div>
                    </details>
                    
<details className="group rounded-2xl border border-slate-200 bg-white" >
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-4 hover:bg-slate-50">
                            <span><span className="block text-sm font-semibold text-slate-900">Suppliers and routing</span><span className="mt-1 block text-xs text-slate-500">Choose providers, fallback order and supplier-specific margins.</span></span>
                            <span className="shrink-0 rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 group-open:hidden">Configure</span>
                            <span className="hidden shrink-0 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-medium text-violet-700 group-open:inline-flex">Expanded</span>
                        </summary>
                        <div className="space-y-5 border-t border-slate-100 p-4 sm:p-5">
<div className="pt-6 border-t border-gray-100">
                        <h3 className="text-lg font-medium text-gray-900 mb-2">VTU Provider Routing</h3>
                        <p className="mb-4 text-sm text-gray-500">Choose the default reseller for Airtime, Data, TV and Electricity, with per-network overrides for Airtime and Data. Education pins stay on Inlomax. Connect Billam in Supplier Price Intelligence; SMEAPI requires the server-side SMEAPI_API_KEY.</p>
                        <label className="block text-sm font-medium text-gray-700 mb-2">Global provider</label>
                        <select value={vtuConfig.globalProvider} onChange={(e) => changeGlobalVtuProvider(e.target.value)} className="w-full border border-gray-200 rounded-lg px-3 py-2">
                            <option value="inlomax">Inlomax</option>
                            {vtuConfig.enabledProviders.includes('smeapi') && <option value="smeapi">SMEAPI</option>}
                            {vtuConfig.enabledProviders.includes('billam') && <option value="billam">Billam</option>}
                        </select>
                        <div className="mt-4 flex gap-5 text-sm">
                            {['inlomax', 'smeapi', 'billam'].map((provider) => (
                                <label key={provider} className="flex items-center gap-2">
                                    <input type="checkbox" checked={vtuConfig.enabledProviders.includes(provider)} disabled={provider === 'inlomax'} onChange={(e) => setVtuConfig((current) => ({ ...current, enabledProviders: e.target.checked ? [...new Set([...current.enabledProviders, provider])] : current.enabledProviders.filter((item) => item !== provider), globalProvider: !e.target.checked && current.globalProvider === provider ? 'inlomax' : current.globalProvider, routes: e.target.checked ? current.routes : Object.fromEntries(Object.entries(current.routes).map(([type, entries]) => [type, Object.fromEntries(Object.entries(entries).map(([network, selected]) => [network, selected.filter((item) => item !== provider)]))])) }))} />
                                    {provider === 'inlomax' ? 'Enable Inlomax' : provider === 'smeapi' ? 'Enable SMEAPI' : 'Enable Billam'}
                                </label>
                            ))}
                        </div>
                        <div className="mt-5 space-y-3">
                            {['AIRTIME', 'DATA'].map((type) => ['MTN', 'GLO', 'AIRTEL', 'T2MOBILE'].map((network) => (
                                <div key={`${type}-${network}`} className="rounded-lg border border-gray-200 p-3">
                                    <p className="mb-2 text-sm font-semibold text-gray-800">{network} {type.toLowerCase()} <span className="font-normal text-gray-400">· order is fallback priority</span></p>
                                    <div className="flex flex-wrap gap-x-4 gap-y-2">
                                        {vtuConfig.enabledProviders.map((provider) => (
                                            <label key={provider} className="flex items-center gap-2 text-xs capitalize text-gray-700">
                                                <input type="checkbox" checked={(vtuConfig.routes[type]?.[network] || [vtuConfig.globalProvider]).includes(provider)} onChange={(e) => toggleNetworkProvider(type, network, provider, e.target.checked)} />
                                                {provider}
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            )))}
                        </div>
                        <p className="mt-3 text-xs text-gray-500">Select more than one API for a network. Airtime uses the selected order for safe fallback; Data loads plans from every selected API and shows which supplier owns each plan.</p>
                        <div className="mt-5 rounded-xl border border-gray-200 p-4">
                            <h4 className="text-sm font-semibold text-gray-900">Supplier profit settings (₦)</h4>
                            <p className="mt-1 text-xs text-gray-500">Airtime profit is independent for each supplier. Other-service profit remains separate. Data profit is configured by supplier, network and plan size, and is added to the normal data markup.</p>
                            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                                {vtuConfig.enabledProviders.map((provider) => (
                                    <label key={provider} className="text-xs font-medium text-gray-700">{provider === 'billam' ? 'Billam' : provider === 'inlomax' ? 'Inlomax' : 'SMEAPI'} · Airtime profit
                                        <input type="number" min="0" step="0.01" value={vtuConfig.providerAirtimeProfit[provider] ?? vtuConfig.providerProfit[provider] ?? 0} onChange={(e) => setVtuConfig({ ...vtuConfig, providerAirtimeProfit: { ...vtuConfig.providerAirtimeProfit, [provider]: Math.max(0, Number(e.target.value) || 0) } })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm" />
                                    </label>
                                ))}
                            </div>
                            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                                {vtuConfig.enabledProviders.map((provider) => (
                                    <label key={provider} className="text-xs font-medium text-gray-700">{provider === 'billam' ? 'Billam' : provider === 'inlomax' ? 'Inlomax' : 'SMEAPI'} · Other services profit
                                        <input type="number" min="0" step="0.01" value={vtuConfig.providerProfit[provider] ?? 0} onChange={(e) => setVtuConfig({ ...vtuConfig, providerProfit: { ...vtuConfig.providerProfit, [provider]: Math.max(0, Number(e.target.value) || 0) } })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm" />
                                    </label>
                                ))}
                            </div>
                            <div className="mt-5 space-y-4">
                                {vtuConfig.enabledProviders.map((provider) => (
                                    <details key={provider} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" open={provider === 'billam'}>
                                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 bg-slate-50 px-4 py-4 marker:content-none">
                                            <span className="flex min-w-0 items-center gap-3">
                                                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold uppercase ${provider === 'billam' ? 'bg-violet-100 text-violet-700' : provider === 'inlomax' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'}`}>{provider.slice(0, 1)}</span>
                                                <span className="min-w-0"><span className="block text-sm font-semibold capitalize text-slate-900">{provider} data profit</span><span className="mt-0.5 block text-xs text-slate-500">Network-specific margin by data size</span></span>
                                            </span>
                                            <span className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 group-open:hidden">Configure</span>
                                            <span className="hidden shrink-0 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-medium text-violet-700 group-open:inline-flex">Expanded</span>
                                        </summary>
                                        <div className="space-y-4 border-t border-slate-100 p-3 sm:p-4">
                                            <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-xs leading-5 text-blue-900">
                                                Enter the profit in naira for each plan-size tier. Exact 1GB and 2GB plans have their own settings; the ranges between them are separate.
                                            </div>
                                            {networkProfitNetworks.map((network) => (
                                                <section key={network} className="rounded-xl border border-slate-200 p-3 sm:p-4">
                                                    <div className="mb-3 flex items-center justify-between gap-2"><h5 className="text-sm font-semibold text-slate-900">{network}</h5><span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Profit · NGN</span></div>
                                                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                                                        {providerDataProfitBuckets.map(([bucket, label, description]) => (
                                                            <label key={bucket} className="block min-w-0 rounded-xl bg-slate-50 p-2.5 text-xs font-medium text-slate-700">
                                                                <span className="block min-h-8 leading-4">{label}</span>
                                                                <span className="relative mt-2 block"><span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">₦</span><input aria-label={`${provider} ${network} ${description} profit in naira`} type="number" min="0" step="1" value={vtuConfig.providerDataProfit[provider]?.[network]?.[bucket] ?? 0} onChange={(e) => {
                                                                    const value = Math.max(0, Number(e.target.value) || 0);
                                                                    setVtuConfig((current) => {
                                                                        const byProvider = { ...current.providerDataProfit };
                                                                        const byNetwork = { ...(byProvider[provider] || {}) };
                                                                        byNetwork[network] = { ...(byNetwork[network] || {}), [bucket]: value };
                                                                        byProvider[provider] = byNetwork;
                                                                        return { ...current, providerDataProfit: byProvider };
                                                                    });
                                                                }} className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-6 pr-2 text-sm font-semibold tabular-nums text-slate-900 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100" /></span>
                                                            </label>
                                                        ))}
                                                    </div>
                                                </section>
                                            ))}
                                        </div>
                                    </details>
                                ))}
                            </div>
                        </div>
                    </div>

                    
                        </div>
                    </details>
                    
<div className="pt-6 border-t border-gray-100">
                        <h3 className="text-lg font-medium text-gray-900 mb-4">Payment Provider</h3>
                        <label className="block text-sm font-medium text-gray-700 mb-2">Active Wallet Funding Provider</label>
                        <select
                            value={activeProvider}
                            onChange={(e) => setActiveProvider(e.target.value as 'monnify' | 'korapay' | 'squad' | 'none')}
                            className="w-full border border-gray-200 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                        >
                            <option value="monnify">Monnify Virtual Account</option>
                            <option value="korapay">KoraPay Virtual Account</option>
                            <option value="squad">Squad Virtual Account</option>
                            <option value="none">Manual funding only</option>
                        </select>
                        {activeProvider === 'squad' && (
                            <div className="mt-4 rounded-lg border border-slate-200 p-4">
                                <label htmlFor="squad-deposit-fee" className="block text-sm font-medium text-gray-700">Squad deposit fee (₦)</label>
                                <p className="mt-1 text-xs text-gray-500">Deducted from each Squad virtual-account deposit before wallet credit. Set to 0 to disable.</p>
                                <input
                                    id="squad-deposit-fee"
                                    type="number"
                                    min="0"
                                    max="100000"
                                    step="0.01"
                                    value={config.squad_deposit_fee ?? 0}
                                    onChange={(event) => setConfig({ ...config, squad_deposit_fee: Math.min(100000, Math.max(0, Number(event.target.value) || 0)) })}
                                    className="mt-3 w-full rounded-lg border border-gray-200 px-3 py-2 focus:ring-2 focus:ring-blue-500"
                                />
                            </div>
                        )}
                    </div>

                    <div className="pt-6 border-t border-gray-100">
                        <h3 className="text-lg font-medium text-gray-900 mb-4">Maintenance</h3>
                        <div className="flex items-center">
                            <input
                                id="maintenance"
                                type="checkbox"
                                checked={config.maintenance || false}
                                onChange={(e) => setConfig({ ...config, maintenance: e.target.checked })}
                                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                            />
                            <label htmlFor="maintenance" className="ml-2 block text-sm text-gray-700">
                                Enable Maintenance Mode (Disable all user purchases)
                            </label>
                        </div>
                    </div>

                    <div className="pt-4">
                        <button
                            type="submit"
                            disabled={saving}
                            className="flex items-center px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-70"
                        >
                            {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                            Save Changes
                        </button>
                    </div>

                </form>
            </div>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
                    <h4 className="text-sm font-medium text-gray-700">Profit This Week</h4>
                    <p className="text-2xl font-semibold text-gray-900 mt-2">{profitData ? (profitData.week?.profit || 0).toLocaleString('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }) : '—'}</p>
                    <p className="text-xs text-gray-500">Transactions: {profitData ? profitData.week?.count ?? 0 : '—'}</p>
                </div>

                <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
                    <h4 className="text-sm font-medium text-gray-700">Profit This Month</h4>
                    <p className="text-2xl font-semibold text-gray-900 mt-2">{profitData ? (profitData.month?.profit || 0).toLocaleString('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }) : '—'}</p>
                    <p className="text-xs text-gray-500">Transactions: {profitData ? profitData.month?.count ?? 0 : '—'}</p>
                </div>

                <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
                    <h4 className="text-sm font-medium text-gray-700">Profit This Year</h4>
                    <p className="text-2xl font-semibold text-gray-900 mt-2">{profitData ? (profitData.year?.profit || 0).toLocaleString('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }) : '—'}</p>
                    <p className="text-xs text-gray-500">Transactions: {profitData ? profitData.year?.count ?? 0 : '—'}</p>
                </div>

                <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
                    <h4 className="text-sm font-medium text-gray-700">Profit So Far</h4>
                    <p className="text-2xl font-semibold text-gray-900 mt-2">{profitData ? (profitData.all?.profit || 0).toLocaleString('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }) : '—'}</p>
                    <p className="text-xs text-gray-500">Transactions: {profitData ? profitData.all?.count ?? 0 : '—'}</p>
                </div>
            </div>

            <div className="mt-6 bg-white p-4 rounded-lg shadow-sm border border-gray-200">
                <div className="flex items-center justify-between mb-4">
                    <h4 className="text-sm font-medium text-gray-700">Daily Profit (Last 7 Days)</h4>
                    <span className="text-xs text-gray-500">{dailyList.length} days</span>
                </div>

                <div className="space-y-3">
                    {dailyList.length ? dailyList.map((entry: any) => (
                        <div key={entry.label} className="space-y-1">
                            <div className="flex items-center justify-between text-xs text-gray-600">
                                <span>{entry.label}</span>
                                <span>{Number(entry.profit || 0).toLocaleString('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 })}</span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
                                <div
                                    className="h-full rounded-full bg-linear-to-r from-blue-500 to-purple-600"
                                    style={{ width: `${Math.max((Number(entry.profit || 0) / maxDailyProfit) * 100, 8)}%` }}
                                />
                            </div>
                        </div>
                    )) : (
                        <p className="text-sm text-gray-500">No daily profit data yet.</p>
                    )}
                </div>
            </div>

            <div className="mt-6 bg-white p-4 rounded-lg shadow-sm border border-gray-200">
                <div className="flex items-center justify-between mb-4">
                    <div>
                        <h4 className="text-sm font-medium text-gray-700">This Week (Monday to Sunday)</h4>
                        <p className="mt-1 text-lg font-semibold text-gray-900">
                            {profitData ? Number(profitData.mondayToSunday?.profit || 0).toLocaleString('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }) : '—'}
                        </p>
                    </div>
                    <span className="text-xs text-gray-500">{profitData?.mondayToSunday?.count ?? 0} transactions</span>
                </div>
                <div className="space-y-3">
                    {mondayToSundayList.map((entry: any) => (
                        <div key={entry.label} className="space-y-1">
                            <div className="flex items-center justify-between text-xs text-gray-600">
                                <span>{entry.label}</span>
                                <span>{Number(entry.profit || 0).toLocaleString('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 })}</span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
                                <div className="h-full rounded-full bg-linear-to-r from-emerald-500 to-cyan-500" style={{ width: `${Math.max((Number(entry.profit || 0) / maxMondayToSundayProfit) * 100, 8)}%` }} />
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
