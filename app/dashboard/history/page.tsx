'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { ArrowLeft, Clock, ArrowDownLeft, ArrowUpRight, Receipt, X } from 'lucide-react';
import Link from 'next/link';
import clsx from 'clsx';

type TransactionReceipt = {
    id: string;
    user_id?: string;
    type?: string;
    amount?: number | string | null;
    charged_amount?: number | string | null;
    service_type?: string | null;
    status?: string | null;
    reference?: string | null;
    created_at: string;
    meta?: {
        service_type?: string;
        payment_source?: string;
        network?: string;
        mobile?: string;
        review_reason?: string;
        principal_amount?: number | string;
        platform_fee?: number | string;
        configured_fee?: number | string;
        credited_amount?: number | string;
        [key: string]: unknown;
    } | null;
};

type ReceiptRow = [string, string];

const formatCurrency = (value: number | string | null | undefined) => `₦${Number(value || 0).toLocaleString()}`;

const isRefundTransaction = (tx: TransactionReceipt) => tx.type === 'refund';
const getDisplayTitle = (tx: TransactionReceipt) => {
    if (isRefundTransaction(tx)) return 'Refund';
    return (tx.meta?.service_type || tx.service_type || tx.type || 'transaction').toString().toUpperCase();
};
const getAmountSign = (tx: TransactionReceipt) => (tx.type === 'deposit' || isRefundTransaction(tx) ? '+' : '-');
const getAmountColorClass = (tx: TransactionReceipt) => (tx.type === 'deposit' || isRefundTransaction(tx) ? 'text-green-600' : 'text-gray-900');

const getTransactionAmount = (tx: TransactionReceipt) => {
    const charged = Number(tx.charged_amount ?? tx.amount ?? 0);
    if ((tx.charged_amount === 0 || tx.charged_amount === '0') && tx.amount != null) {
        return Number(tx.amount);
    }
    return charged;
};

const getReceiptAmountLabel = (tx: TransactionReceipt) => tx.meta?.admin_adjustment === 'credit' ? 'Amount Credited' : tx.meta?.admin_adjustment === 'debit' ? 'Amount Deducted' : isRefundTransaction(tx) ? 'Amount Refunded' : 'Amount Paid';

const receiptRows = (tx: TransactionReceipt): ReceiptRow[] => [
    ['Receipt Ref', tx.reference || 'N/A'],
    ...(isRefundTransaction(tx) ? ([
        ['Original Receipt Ref', tx.meta?.original_reference || tx.meta?.original_tx_id || 'N/A']
    ] as ReceiptRow[]) : []),
    ['Service', isRefundTransaction(tx) ? 'Refund' : (tx.meta?.service_type || tx.service_type || tx.type || 'Transaction').toString().toUpperCase()],
    ['Status', tx.status || 'pending'],
    ...(tx.meta?.review_reason === 'daily_limit_exceeded' ? ([
        ['Review note', 'Daily Squad funding limit exceeded. This deposit is pending review and has not been added to your wallet.']
    ] as ReceiptRow[]) : []),
    ...(tx.meta?.review_reason === 'deposit_not_greater_than_fee' ? ([
        ['Review note', 'The configured Squad fee is at least the deposit amount. This deposit is pending review and has not been added to your wallet.']
    ] as ReceiptRow[]) : []),
    [getReceiptAmountLabel(tx), formatCurrency(getTransactionAmount(tx))],
    ...(Number(tx.meta?.platform_fee ?? tx.meta?.configured_fee ?? 0) > 0 ? ([
        ['Squad platform fee', `- ${formatCurrency(tx.meta?.platform_fee ?? tx.meta?.configured_fee)}`],
        ['Added to wallet', formatCurrency(tx.meta?.credited_amount ?? 0)],
    ] as ReceiptRow[]) : []),
    ...(tx.meta?.admin_action ? ([['Adjustment', tx.meta.admin_adjustment === 'credit' ? 'Admin wallet credit' : 'Admin wallet debit'], ...(tx.meta.note ? [['Admin note', String(tx.meta.note)] as ReceiptRow] : [])] as ReceiptRow[]) : []),
    ...(tx.meta?.payment_source ? ([['Payment Source', tx.meta.payment_source]] as ReceiptRow[]) : []),
    ...(tx.meta?.network ? ([['Network / Provider', tx.meta.network]] as ReceiptRow[]) : []),
    ...(tx.meta?.plan_name || tx.meta?.data_plan ? ([['Plan', String(tx.meta.plan_name || tx.meta.data_plan)]] as ReceiptRow[]) : []),
    ...(tx.meta?.validity ? ([['Validity', String(tx.meta.validity)]] as ReceiptRow[]) : []),
    ...(tx.meta?.mobile ? ([['Customer / Meter / IUC', tx.meta.mobile]] as ReceiptRow[]) : []),
    ...(tx.meta?.order_uid ? ([['Billam Order ID', String(tx.meta.order_uid)]] as ReceiptRow[]) : []),
    ...(tx.meta?.customer_name ? ([['Customer Name', String(tx.meta.customer_name)]] as ReceiptRow[]) : []),
    ...(tx.meta?.customer_address ? ([['Customer Address', String(tx.meta.customer_address)]] as ReceiptRow[]) : []),
    ...(tx.meta?.package_name ? ([['Package', String(tx.meta.package_name)]] as ReceiptRow[]) : []),
    ...(tx.meta?.electricity_token ? ([['Electricity Token', String(tx.meta.electricity_token)]] as ReceiptRow[]) : []),
    ...(tx.meta?.electricity_units ? ([['Units', String(tx.meta.electricity_units)]] as ReceiptRow[]) : []),
    ...(Array.isArray(tx.meta?.pins) ? ([['Recharge / Education PINs', JSON.stringify(tx.meta.pins)]] as ReceiptRow[]) : []),
    ...(tx.meta?.balance_before !== undefined && tx.meta?.balance_after !== undefined ? ([
        ['Balance Before', formatCurrency(tx.meta.balance_before as number | string)],
        ['Balance After', formatCurrency(tx.meta.balance_after as number | string)],
    ] as ReceiptRow[]) : []),
    ['Date', new Date(tx.created_at).toLocaleString()],
];

function HistoryPageContent() {
    const searchParams = useSearchParams();
    const [transactions, setTransactions] = useState<TransactionReceipt[]>([]);
    const [selectedReceipt, setSelectedReceipt] = useState<TransactionReceipt | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchHistory = async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
                const { data } = await supabase
                    .from('transactions')
                    .select('*')
                    .eq('user_id', user.id)
                    .order('created_at', { ascending: false });
                setTransactions(data || []);
            }

            setLoading(false);
        };
        fetchHistory();
    }, []);

    useEffect(() => {
        const txId = searchParams?.get('txId');
        if (!txId || transactions.length === 0) return;

        const tx = transactions.find((transaction) => transaction.id === txId);
        if (tx) {
            setSelectedReceipt(tx);
        }

    }, [searchParams, transactions]);

    return (
        <div className="max-w-2xl mx-auto">
            <div className="flex items-center gap-4 mb-6">
                <Link href="/dashboard" className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                    <ArrowLeft className="h-5 w-5 text-gray-600" />
                </Link>
                <h1 className="text-xl font-bold text-gray-900">Transaction History</h1>
                <h1 className="text-2xl  font-bold text-blue-600 tracking-tight">MEDERSUB</h1>
            </div>

            <div className="space-y-4">
                {loading ? (
                    <div className="text-center py-10 text-gray-400">Loading...</div>
                ) : transactions.length === 0 ? (
                    <div className="text-center py-10 bg-white rounded-xl border border-gray-100">
                        <Clock className="h-10 w-10 text-gray-300 mx-auto mb-3" />
                        <p className="text-gray-500">No transactions yet.</p>
                    </div>
                ) : (
                    transactions.map((tx) => (
                        <div key={tx.id} className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
                            <div className="flex justify-between items-center">
                                <div className="flex items-center gap-4">
                                    <div className={clsx("h-10 w-10 rounded-full flex items-center justify-center",
                                        tx.type === 'deposit' || isRefundTransaction(tx) ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'
                                    )}>
                                        {tx.type === 'deposit' || isRefundTransaction(tx) ? <ArrowDownLeft className="h-5 w-5" /> : <ArrowUpRight className="h-5 w-5" />}
                                    </div>
                                    <div>
                                        <h4 className="font-semibold text-gray-900 leading-tight">
                                            {getDisplayTitle(tx)}
                                        </h4>
                                        <p className="text-xs text-gray-500 mt-1">
                                            {new Date(tx.created_at).toLocaleDateString()} • {new Date(tx.created_at).toLocaleTimeString()}
                                        </p>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <span className={clsx("font-bold block", getAmountColorClass(tx))}>
                                        {getAmountSign(tx)}{formatCurrency(getTransactionAmount(tx))}
                                    </span>
                                    <span className={clsx("text-xs capitalize px-2 py-0.5 rounded-full inline-block mt-1",
                                        tx.status === 'success' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'
                                    )}>
                                        {tx.status}
                                    </span>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedReceipt(tx)}
                                className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border border-blue-100 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100"
                            >
                                <Receipt className="h-4 w-4" /> View detailed receipt
                            </button>
                        </div>
                    ))
                )}
            </div>

            {selectedReceipt && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4" role="dialog" aria-modal="true">
                    <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl">
                        <div className="bg-gradient-to-br from-slate-950 via-blue-950 to-blue-800 px-6 py-6 text-white">
                            <div className="flex items-start justify-between">
                                <div>
                                    <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-200">MEDERSUB</p>
                                    <h2 className="mt-2 text-xl font-bold">Payment receipt</h2>
                                    <p className="mt-1 text-xs text-blue-100">Official transaction record</p>
                                </div>
                                <button onClick={() => setSelectedReceipt(null)} className="rounded-full bg-white/10 p-2 text-white hover:bg-white/20" aria-label="Close receipt">
                                    <X className="h-5 w-5" />
                                </button>
                            </div>
                            <div className="mt-6">
                                <p className="text-xs font-medium text-blue-100">{getReceiptAmountLabel(selectedReceipt)}</p>
                                <p className="mt-1 text-3xl font-extrabold tracking-tight">{getAmountSign(selectedReceipt)}{formatCurrency(getTransactionAmount(selectedReceipt))}</p>
                                <span className={clsx("mt-3 inline-flex rounded-full px-3 py-1 text-xs font-bold capitalize",
                                    selectedReceipt.status === 'success' ? 'bg-emerald-400/20 text-emerald-100' : selectedReceipt.status === 'failed' ? 'bg-rose-400/20 text-rose-100' : 'bg-amber-300/20 text-amber-100'
                                )}>{selectedReceipt.status || 'pending'}</span>
                            </div>
                        </div>
                        <div className="px-6 py-5">
                            <div className="mb-4 flex items-center justify-between gap-3">
                                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Transaction details</span>
                                <span className="text-xs text-slate-400">{new Date(selectedReceipt.created_at).toLocaleDateString()}</span>
                            </div>
                            <div className="space-y-0">
                                {receiptRows(selectedReceipt).map(([label, value]) => (
                                    <div key={label} className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-4 border-b border-slate-100 py-3 text-sm last:border-0">
                                        <span className="text-slate-500">{label}</span>
                                        <span className="min-w-0 break-words text-right font-semibold text-slate-900">{value}</span>
                                    </div>
                                ))}
                            </div>
                            <div className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-center">
                                <p className="text-xs text-slate-500">Keep this receipt for your records.</p>
                                <p className="mt-1 text-[10px] font-semibold tracking-wide text-slate-400">MEDERSUB · SECURE INSTANT TOP-UP PLATFORM</p>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function HistoryPage() {
    return (
        <Suspense fallback={<div className="max-w-2xl mx-auto py-10 text-center text-gray-400">Loading...</div>}>
            <HistoryPageContent />
        </Suspense>
    );
}
