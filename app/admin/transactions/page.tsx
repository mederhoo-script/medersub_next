'use client';
import { useState, useEffect, useRef } from 'react';
import { Loader2, Search, Receipt, X } from 'lucide-react';
import clsx from 'clsx';

type AdminTransaction = {
    id: string;
    user_id?: string;
    service_id?: string | null;
    type?: string;
    amount?: number | string | null;
    charged_amount?: number | string | null;
    service_type?: string | null;
    status?: string | null;
    reference?: string | null;
    provider?: string | null;
    provider_ref?: string | null;
    created_at: string;
    profiles?: { full_name?: string | null; email?: string | null } | null;
    meta?: {
        provider_ref?: string;
        inlomax_id?: string;
        service_type?: string;
        mobile?: string;
        network?: string;
        payment_source?: string;
        provider_status?: string;
        provider_message?: string;
        provider_response?: unknown;
        api_response?: unknown;
        response?: unknown;
        [key: string]: unknown;
    } | null;
};

const formatReceiptValue = (value: unknown): string => {
    if (value === null || value === undefined || value === '') return '';
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
    return JSON.stringify(value) ?? String(value);
};

export default function AdminTransactionsPage() {
    const [transactions, setTransactions] = useState<AdminTransaction[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'amount-high' | 'amount-low' | 'status' | 'type'>('newest');
    const [selectedReceipt, setSelectedReceipt] = useState<AdminTransaction | null>(null);
    const [processingRefunds, setProcessingRefunds] = useState<string[]>([]);
    const processingRefundsRef = useRef<Set<string>>(new Set());

    useEffect(() => {
        const fetchTx = async () => {
            try {
                const res = await fetch('/api/admin/transactions');
                const data = await res.json();
                if (Array.isArray(data)) {
                    setTransactions(data);
                }
            } catch (error) {
                console.error('Failed to fetch transactions', error);
            } finally {
                setLoading(false);
            }
        };
        fetchTx();
    }, []);

    const filteredTx = transactions.filter(tx => {
        const term = searchTerm.trim().toLowerCase();
        if (!term) return true;
        return (
            tx.reference?.toLowerCase().includes(term) ||
            tx.meta?.inlomax_id?.toLowerCase?.().includes(term) ||
            tx.meta?.provider_ref?.toLowerCase?.().includes(term) ||
            tx.profiles?.email?.toLowerCase().includes(term) ||
            tx.profiles?.full_name?.toLowerCase().includes(term) ||
            tx.type?.toLowerCase().includes(term) ||
            tx.status?.toLowerCase().includes(term)
        );
    }).sort((a, b) => {
        switch (sortBy) {
            case 'oldest': return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
            case 'amount-high': return Number(b.charged_amount ?? b.amount ?? 0) - Number(a.charged_amount ?? a.amount ?? 0);
            case 'amount-low': return Number(a.charged_amount ?? a.amount ?? 0) - Number(b.charged_amount ?? b.amount ?? 0);
            case 'status': return (a.status ?? '').localeCompare(b.status ?? '');
            case 'type': return (a.type ?? '').localeCompare(b.type ?? '');
            case 'newest':
            default: return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        }
    });
    const isDataReceipt = (selectedReceipt?.meta?.service_type || selectedReceipt?.service_type || '').toUpperCase() === 'DATA';
    const receiptPurchaseRows: [string, string][] = selectedReceipt ? ([
        [isDataReceipt ? 'Data Plan' : 'Purchased Item / Plan', formatReceiptValue(selectedReceipt.meta?.plan_name ?? selectedReceipt.meta?.planName ?? selectedReceipt.meta?.product_name)],
        ['Service ID', formatReceiptValue(selectedReceipt.service_id ?? selectedReceipt.meta?.service_id)],
        ['Provider Service ID', formatReceiptValue(selectedReceipt.meta?.provider_service_id)],
        ...(isDataReceipt ? [
            ['Data Type', formatReceiptValue(selectedReceipt.meta?.data_type)],
            ['Validity', formatReceiptValue(selectedReceipt.meta?.validity)],
        ] : [
            ['Meter Type', formatReceiptValue(selectedReceipt.meta?.meter_type)],
            ['Quantity', formatReceiptValue(selectedReceipt.meta?.quantity)],
            ['Education PINs', selectedReceipt.meta?.service_type === 'EDUCATION' ? formatReceiptValue(selectedReceipt.meta?.pins) : ''],
            ['Billam Order ID', formatReceiptValue(selectedReceipt.meta?.order_uid)],
            ['Customer Name', formatReceiptValue(selectedReceipt.meta?.customer_name)],
            ['Customer Address', formatReceiptValue(selectedReceipt.meta?.customer_address)],
            ['Package', formatReceiptValue(selectedReceipt.meta?.package_name)],
            ['Electricity Token', formatReceiptValue(selectedReceipt.meta?.electricity_token)],
            ['Electricity Units', formatReceiptValue(selectedReceipt.meta?.electricity_units)],
            ['Recharge PINs', formatReceiptValue(selectedReceipt.meta?.pins)],
        ]),
        ['Ported Number', selectedReceipt.meta?.ported_number === undefined ? '' : selectedReceipt.meta.ported_number ? 'Yes' : 'No'],
    ] as [string, string][]).filter(([, value]) => value.length > 0) : [];

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4">
                <h1 className="text-xl md:text-2xl font-bold text-gray-900">Transaction Logs</h1>
                <div className="flex w-full flex-col gap-2 sm:flex-row md:w-auto">
                    <div className="relative min-w-0 flex-1 md:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search ref or email..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full rounded-lg border border-gray-200 py-2 pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>
                    <label className="flex shrink-0 items-center gap-2 text-sm text-gray-500">
                        <span>Sort by</span>
                        <select
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                            className="min-w-0 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:ring-2 focus:ring-blue-500"
                        >
                            <option value="newest">Newest first</option>
                            <option value="oldest">Oldest first</option>
                            <option value="amount-high">Amount: high to low</option>
                            <option value="amount-low">Amount: low to high</option>
                            <option value="status">Status</option>
                            <option value="type">Transaction type</option>
                        </select>
                    </label>
                </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                        <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Reference</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">User</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Inlomax ID</th>
                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Time</th>
                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                        {loading ? (
                            <tr>
                                <td colSpan={9} className="px-6 py-8 text-center">
                                    <div className="flex justify-center"><Loader2 className="h-8 w-8 animate-spin text-blue-500" /></div>
                                </td>
                            </tr>
                        ) : filteredTx.length === 0 ? (
                            <tr>
                                <td colSpan={9} className="px-6 py-8 text-center text-gray-500">
                                    No transactions found.
                                </td>
                            </tr>
                        ) : (
                            filteredTx.map((tx) => (
                                <tr key={tx.id} className="hover:bg-gray-50">
                                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                                        {tx.reference}
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                        <div>{tx.profiles?.full_name || 'Unknown'}</div>
                                        <div className="text-xs text-gray-400">{tx.profiles?.email}</div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 uppercase">
                                        {tx.type}
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold">
                                        <span className={tx.type === 'deposit' ? 'text-green-600' : 'text-gray-900'}>
                                            {tx.type === 'deposit' ? '+' : '-'}₦{tx.amount?.toLocaleString()}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <span className={clsx("px-2 inline-flex text-xs leading-5 font-semibold rounded-full capitalize",
                                            tx.status === 'success' ? 'bg-green-100 text-green-800' :
                                                tx.status === 'pending' ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-800'
                                        )}>
                                            {tx.status}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-xs font-mono text-gray-600">
                                        {tx.meta?.inlomax_id || tx.meta?.provider_ref || 'N/A'}
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm text-gray-500">
                                        {new Date(tx.created_at).toLocaleDateString()}
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm text-gray-500">
                                        {new Date(tx.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                        <button
                                            type="button"
                                            onClick={() => setSelectedReceipt(tx)}
                                            className="mr-2 inline-flex items-center gap-1 rounded-md bg-blue-50 px-3 py-1 text-xs text-blue-700 hover:bg-blue-100"
                                        >
                                            <Receipt className="h-3 w-3" /> Receipt
                                        </button>
                                        {(tx.status?.toLowerCase() === 'success' || tx.status?.toLowerCase() === 'failed') && tx.type?.toLowerCase() !== 'refund' && tx.type?.toLowerCase() !== 'deposit' && (
                                            <button
                                                disabled={processingRefundsRef.current.has(tx.id)}
                                                onClick={async () => {
                                                    if (!confirm('Are you sure you want to refund this transaction?')) return;
                                                    if (processingRefundsRef.current.has(tx.id)) return;
                                                    processingRefundsRef.current.add(tx.id);
                                                    setProcessingRefunds(Array.from(processingRefundsRef.current));

                                                    try {
                                                        const res = await fetch('/api/admin/transactions/refund', {
                                                            method: 'POST',
                                                            headers: { 'Content-Type': 'application/json' },
                                                            body: JSON.stringify({ transactionId: tx.id, reason: 'Admin Manual Refund' })
                                                        });
                                                        const data = await res.json();
                                                        if (res.ok) {
                                                            alert('Refund Successful');
                                                            window.location.reload();
                                                        } else {
                                                            processingRefundsRef.current.delete(tx.id);
                                                            setProcessingRefunds(Array.from(processingRefundsRef.current));
                                                            alert(data?.error || 'Refund Failed');
                                                        }
                                                    } catch {
                                                        processingRefundsRef.current.delete(tx.id);
                                                        setProcessingRefunds(Array.from(processingRefundsRef.current));
                                                        alert('Error processing refund');
                                                    }
                                                }}
                                                className={clsx(
                                                    'px-3 py-1 rounded-md text-xs',
                                                    processingRefundsRef.current.has(tx.id)
                                                        ? 'bg-red-100 text-red-300 cursor-not-allowed'
                                                        : 'text-red-600 hover:text-red-900 bg-red-50'
                                                )}
                                            >
                                                Refund
                                            </button>
                                        )}
                                        {tx.type?.toLowerCase() === 'refund' && (
                                            <button
                                                disabled={processingRefundsRef.current.has(tx.id)}
                                                onClick={async () => {
                                                    if (!confirm('Delete this refund and charge the amount back to the user?')) return;
                                                    if (processingRefundsRef.current.has(tx.id)) return;
                                                    processingRefundsRef.current.add(tx.id);
                                                    setProcessingRefunds(Array.from(processingRefundsRef.current));

                                                    try {
                                                        const res = await fetch('/api/admin/transactions/refund', {
                                                            method: 'DELETE',
                                                            headers: { 'Content-Type': 'application/json' },
                                                            body: JSON.stringify({ transactionId: tx.id, reason: 'Admin Delete Refund' })
                                                        });
                                                        const data = await res.json();
                                                        if (res.ok) {
                                                            alert('Refund deleted and amount charged back');
                                                            window.location.reload();
                                                        } else {
                                                            processingRefundsRef.current.delete(tx.id);
                                                            setProcessingRefunds(Array.from(processingRefundsRef.current));
                                                            alert(data?.error || 'Failed to delete refund');
                                                        }
                                                    } catch {
                                                        processingRefundsRef.current.delete(tx.id);
                                                        setProcessingRefunds(Array.from(processingRefundsRef.current));
                                                        alert('Error deleting refund');
                                                    }
                                                }}
                                                className={clsx(
                                                    'px-3 py-1 rounded-md text-xs',
                                                    processingRefundsRef.current.has(tx.id)
                                                        ? 'bg-gray-100 text-gray-300 cursor-not-allowed'
                                                        : 'text-gray-600 hover:text-gray-900 bg-gray-50'
                                                )}
                                            >
                                                Delete
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {selectedReceipt && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="admin-receipt-title"
                    onClick={(event) => { if (event.target === event.currentTarget) setSelectedReceipt(null); }}
                >
                    <section className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
                        <header className="flex items-start justify-between border-b border-slate-100 bg-slate-50 px-5 py-4 sm:px-7">
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-700">Medersub · Admin</p>
                                <h2 id="admin-receipt-title" className="mt-1 text-xl font-bold tracking-tight text-slate-900">Transaction receipt</h2>
                                <p className="mt-1 text-xs text-slate-500">Internal transaction record and provider trace</p>
                            </div>
                            <button onClick={() => setSelectedReceipt(null)} className="rounded-full p-2 text-slate-500 transition hover:bg-slate-200 hover:text-slate-900" aria-label="Close receipt">
                                <X className="h-5 w-5" />
                            </button>
                        </header>

                        <div className="overflow-y-auto px-5 py-5 sm:px-7">
                            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div>
                                        <p className="text-xs font-medium text-slate-500">Transaction amount</p>
                                        <p className="mt-1 text-3xl font-bold tracking-tight text-slate-950">₦{Number(selectedReceipt.charged_amount ?? selectedReceipt.amount ?? 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                        <p className="mt-1 break-all font-mono text-xs text-slate-500">{selectedReceipt.reference || 'No reference'}</p>
                                    </div>
                                    <span className={clsx(
                                        "inline-flex items-center rounded-full px-3 py-1 text-xs font-bold capitalize",
                                        selectedReceipt.status?.toLowerCase() === 'success' ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' :
                                        selectedReceipt.status?.toLowerCase() === 'pending' ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200' :
                                        'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                                    )}>{selectedReceipt.status || 'unknown'}</span>
                                </div>
                                {selectedReceipt.meta?.balance_before !== undefined && selectedReceipt.meta?.balance_after !== undefined && (
                                    <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-blue-100 bg-blue-50/70 p-3">
                                        <div>
                                            <p className="text-[11px] uppercase tracking-wide text-slate-500">Balance before</p>
                                            <p className="mt-1 text-sm font-bold text-slate-900">₦{Number(selectedReceipt.meta.balance_before).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                        </div>
                                        <div>
                                            <p className="text-[11px] uppercase tracking-wide text-slate-500">Balance after</p>
                                            <p className="mt-1 text-sm font-bold text-slate-900">₦{Number(selectedReceipt.meta.balance_after).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                        </div>
                                    </div>
                                )}
                                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-dashed border-slate-200 pt-4">
                                    <div>
                                        <p className="text-[11px] uppercase tracking-wide text-slate-500">Wallet amount</p>
                                        <p className="mt-1 text-sm font-semibold text-slate-900">₦{Number(selectedReceipt.amount ?? 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                    </div>
                                    <div>
                                        <p className="text-[11px] uppercase tracking-wide text-slate-500">Charged amount</p>
                                        <p className="mt-1 text-sm font-semibold text-slate-900">₦{Number(selectedReceipt.charged_amount ?? selectedReceipt.amount ?? 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                    </div>
                                </div>
                            </div>

                            <div className="mt-5">
                                <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Transaction information</h3>
                                <div className="overflow-hidden rounded-xl border border-slate-200">
                                    {([
                                        ['Transaction ID', selectedReceipt.id],
                                        ['Customer', selectedReceipt.profiles?.full_name || 'Unknown'],
                                        ['Customer email', selectedReceipt.profiles?.email || 'N/A'],
                                        ['User ID', selectedReceipt.user_id || 'N/A'],
                                        ['Transaction type', selectedReceipt.type || 'N/A'],
                                        ['Service', (selectedReceipt.meta?.service_type || selectedReceipt.service_type || selectedReceipt.type || 'Transaction').toString().toUpperCase()],
                                        ['Customer / Meter / IUC', formatReceiptValue(selectedReceipt.meta?.mobile) || 'N/A'],
                                        ['Network', formatReceiptValue(selectedReceipt.meta?.network) || 'N/A'],
                                        ['Provider', formatReceiptValue(selectedReceipt.meta?.provider) || selectedReceipt.provider || 'N/A'],
                                        ['Provider reference', formatReceiptValue(selectedReceipt.meta?.provider_ref || selectedReceipt.provider_ref || selectedReceipt.meta?.inlomax_id) || 'N/A'],
                                        ...receiptPurchaseRows,
                                        ['Payment source', formatReceiptValue(selectedReceipt.meta?.payment_source) || 'wallet'],
                                        ['Provider status', formatReceiptValue(selectedReceipt.meta?.provider_status) || 'N/A'],
                                        ['Provider message', formatReceiptValue(selectedReceipt.meta?.provider_message) || 'N/A'],
                                        ['Date and time', new Date(selectedReceipt.created_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'medium' })],
                                    ] as [string, string][]).map(([label, value]) => (
                                        <div key={label} className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-3 border-b border-slate-100 px-4 py-3 last:border-0">
                                            <span className="text-xs text-slate-500">{label}</span>
                                            <span className="min-w-0 break-words text-right text-xs font-semibold text-slate-800">{value}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {(() => {
                                const apiResponse = selectedReceipt.meta?.provider_response ?? selectedReceipt.meta?.api_response ?? selectedReceipt.meta?.response;
                                return (
                                    <div className="mt-5">
                                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                            <div>
                                                <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Provider API response</h3>
                                                <p className="mt-1 text-xs text-slate-400">Raw response captured when the provider was called</p>
                                            </div>
                                            <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-600">Debug trace</span>
                                        </div>
                                        {apiResponse !== undefined && apiResponse !== null ? (
                                            <pre className="max-h-80 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-4 text-[11px] leading-relaxed text-emerald-300"><code>{typeof apiResponse === 'string' ? apiResponse : JSON.stringify(apiResponse, null, 2)}</code></pre>
                                        ) : (
                                            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center text-xs text-slate-500">
                                                No provider API response was stored for this transaction.
                                            </div>
                                        )}
                                    </div>
                                );
                            })()}
                            <p className="mt-5 text-center text-[10px] text-slate-400">Generated by Medersub · Confidential administrative record</p>
                        </div>

                        <footer className="flex justify-end border-t border-slate-100 bg-slate-50 px-5 py-3 sm:px-7">
                            <button onClick={() => setSelectedReceipt(null)} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700">Close receipt</button>
                        </footer>
                    </section>
                </div>
            )}
        </div>
    );
}

