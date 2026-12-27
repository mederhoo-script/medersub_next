'use client';
import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { Smartphone, Loader2, ArrowLeft, CheckCircle2, Fingerprint } from 'lucide-react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import SpendingBalances from '@/components/dashboard/spending-balances';
import { useDefaultPaymentSource } from '@/components/dashboard/use-default-payment-source';
import { useTransactionPin } from '@/components/dashboard/use-transaction-pin';
import type { PricingSettings } from '@/utils/pricing';

interface RechargePinPlan {
    serviceID: string;
    network: string;
    denomination: number;
    amount: string;
    minQuantity: number;
    maxQuantity: number;
}

interface PurchasedPin {
    pin: string;
    serial?: string;
    serial_number?: string;
}

export default function EducationPage() {
    const { requestPin, requestBiometricApproval, PinDialog, biometricSupported, biometricSupportMessage } = useTransactionPin();
    const router = useRouter();
    const [rechargePinPlans, setRechargePinPlans] = useState<RechargePinPlan[]>([]);
    const [pricing, setPricing] = useState<PricingSettings>({});
    const [providerProfit, setProviderProfit] = useState<Record<string, number>>({});
    const [loadingServices, setLoadingServices] = useState(true);
    const [selectedService, setSelectedService] = useState<RechargePinPlan | null>(null);
    const [quantity, setQuantity] = useState(1);
    const [requestId, setRequestId] = useState('');
    const { paymentSource, setPaymentSource } = useDefaultPaymentSource();
    const [loading, setLoading] = useState(false);
    const [status, setStatus] = useState<{ type: 'success' | 'error' | 'info', msg: string } | null>(null);
    const [purchasedPins, setPurchasedPins] = useState<PurchasedPin[]>([]);

    useEffect(() => {
        fetchServices();
        fetch('/api/pricing')
            .then((response) => response.ok ? response.json() : null)
            .then((response) => { if (response?.status === 'success') setPricing(response.data); })
            .catch(() => undefined);
    }, []);

    const fetchServices = async () => {
        setLoadingServices(true);
        try {
            const res = await fetch('/api/services');
            const response = await res.json();
            console.log(response);
            if (response.data && Array.isArray(response.data.rechargePinPlans)) {
                setRechargePinPlans(response.data.rechargePinPlans);
                setProviderProfit(response.data.providerConfig?.providerProfit || {});
            }
        } catch (error) {
            console.error("Failed to fetch services", error);
        } finally {
            setLoadingServices(false);
        }
    };

    const calculateTotal = () => {
        if (!selectedService) return 0;
        const markupPerPin = Math.max(0, Number(pricing.markup || 0)) + Number(providerProfit.billam || 0);
        return (Number(selectedService.amount) + markupPerPin) * quantity;
    };

    const submitPurchase = async (approvalType: 'pin' | 'biometric') => {
        if (!selectedService) return;
        setLoading(true);
        setStatus(null);
        setPurchasedPins([]);

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                router.push('/login');
                return;
            }

            const totalAmount = Number(selectedService.amount) * quantity;
            const purchaseRequestId = requestId || `MSRP-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
            setRequestId(purchaseRequestId);

            const body: Record<string, unknown> = {
                userId: user.id,
                serviceType: 'RECHARGE_PIN',
                amount: totalAmount,
                mobileNumber: '',
                serviceID: String(selectedService.denomination),
                network: selectedService.network,
                quantity: quantity,
                requestId: purchaseRequestId,
                paymentSource,
            };

            if (approvalType === 'biometric') {
                const biometricToken = await requestBiometricApproval();
                if (!biometricToken) {
                    setStatus({ type: 'error', msg: 'Fingerprint approval was cancelled.' });
                    return;
                }
                body.biometricToken = biometricToken;
            } else {
                const transactionPin = await requestPin();
                if (!transactionPin) {
                    setStatus({ type: 'error', msg: 'Transaction PIN is required.' });
                    return;
                }
                body.transactionPin = transactionPin;
            }

            const res = await fetch('/api/purchase', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });

            const data = await res.json();

            if (data.error) {
                setStatus({ type: 'error', msg: data.error });
            } else if (data.status && String(data.status).toLowerCase() !== 'success') {
                const providerStatus = String(data.status).toLowerCase();
                const isPurchaseFailure = ['failed', 'failure', 'fail', 'error', 'rejected', 'cancelled', 'canceled'].includes(providerStatus);
                setStatus({ type: isPurchaseFailure ? 'error' : 'info', msg: data.message || `Provider status recorded: ${data.status}. You can review it in transaction history.` });
                router.refresh();
            } else {
                setStatus({ type: 'success', msg: `Successfully purchased ${quantity} ${selectedService.network} recharge PIN(s)!` });
                if (data.pins && Array.isArray(data.pins)) {
                    setPurchasedPins(data.pins.map((pin: any) => ({ pin: String(pin.pin || ''), serial: String(pin.serial || pin.serial_number || '') })));
                }
                setSelectedService(null);
                setQuantity(1);
                setRequestId('');
                router.refresh();
            }

        } catch (error) {
            const message = error instanceof Error ? error.message : 'Something went wrong.';
            setStatus({ type: 'error', msg: message });
        } finally {
            setLoading(false);
        }
    };

    const handlePurchase = async (e: React.FormEvent) => {
        e.preventDefault();
        await submitPurchase('pin');
    };

    const handleBiometricPurchase = async (e: React.MouseEvent<HTMLButtonElement>) => {
        e.preventDefault();
        await submitPurchase('biometric');
    };

    return (
        <div className="max-w-2xl mx-auto">
            <div className="flex items-center gap-4 mb-6">
                <Link href="/dashboard" className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                    <ArrowLeft className="h-5 w-5 text-gray-600" />
                </Link>
                <div className="min-w-0 flex-1"><h1 className="text-xl font-bold text-gray-900">Buy Recharge PINs</h1><span className="mt-1 inline-flex rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700">BILLAM SUPPLIER</span></div>
                <h1 className="text-2xl items-right font-bold text-blue-600 tracking-tight">MEDERSUB</h1>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <form onSubmit={handlePurchase} className="space-y-6">

                    {/* Network and denomination selection */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-3">Select Network and Denomination</label>
                        {loadingServices ? (
                            <div className="flex items-center justify-center py-8">
                                <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                {rechargePinPlans.map((service) => {
                                    const pricePerPin = Number(service.amount) + Math.max(0, Number(pricing.markup || 0)) + Number(providerProfit.billam || 0);

                                    return (
                                        <button
                                            key={`${service.network}-${service.serviceID}`}
                                            type="button"
                                            onClick={() => setSelectedService(service)}
                                            className={`flex flex-col items-center p-4 rounded-xl border-2 transition-all ${selectedService?.serviceID === service.serviceID && selectedService?.network === service.network
                                                    ? 'border-green-600 bg-green-50'
                                                    : 'border-gray-200 bg-white hover:bg-gray-50'
                                                }`}
                                        >
                                            <Smartphone className={`h-10 w-10 mb-2 ${selectedService?.serviceID === service.serviceID
                                                    ? 'text-green-600'
                                                    : 'text-gray-400'
                                                }`} />
                                            <span className="font-bold text-lg">{service.network} ₦{service.denomination.toLocaleString()}</span>
                                            <span className="text-sm text-gray-600">₦{pricePerPin.toLocaleString()}/pin</span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                        {rechargePinPlans.length === 0 && !loadingServices && (
                            <p className="text-xs text-red-500 mt-1">No B recharge PIN plans available. Configure B in Admin → Supplier Price Intelligence.</p>
                        )}
                    </div>

                    {/* Quantity Selection */}
                    {selectedService && (
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Quantity (1-60 cards)</label>
                            <input
                                type="number"
                                min="1"
                                max="60"
                                required
                                value={quantity}
                                onChange={(e) => setQuantity(Math.min(60, Math.max(1, Number(e.target.value) || 1)))}
                                className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-green-500"
                                placeholder="Enter quantity"
                            />
                        </div>
                    )}

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">Payment Source</label>
                        <SpendingBalances paymentSource={paymentSource} />
                        <select
                            value={paymentSource}
                            onChange={(e) => setPaymentSource(e.target.value as 'wallet' | 'reward')}
                            className="w-full mt-2 px-4 py-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-green-500 bg-white"
                        >
                            <option value="wallet">Main Wallet</option>
                            <option value="reward">Reward Balance</option>
                        </select>
                    </div>

                    {/* Total Amount Display */}
                    {selectedService && (
                        <div className="bg-blue-50 p-4 rounded-xl">
                            <div className="flex justify-between items-center">
                                <span className="text-sm font-medium text-gray-700">Total Amount:</span>
                                <span className="text-2xl font-bold text-blue-600">₦{calculateTotal().toLocaleString()}</span>
                            </div>
                            <p className="text-xs text-gray-500 mt-1">
                                {quantity} × {selectedService.network} ₦{selectedService.denomination} recharge PIN(s)
                            </p>
                        </div>
                    )}

                    {/* Status Messages */}
                    {status && (
                        <div role={status.type === 'error' ? 'alert' : undefined} className={`p-4 rounded-xl text-sm ${status.type === 'success' ? 'border border-green-200 bg-green-50 text-green-700' : status.type === 'error' ? 'border border-red-200 bg-red-50 font-medium text-red-700' : 'bg-slate-100 text-slate-700'
                            }`}>
                            {status.msg}
                        </div>
                    )}

                    {/* Purchased Pins Display */}
                    {purchasedPins.length > 0 && (
                        <div className="bg-green-50 p-4 rounded-xl border border-green-200">
                            <div className="flex items-center gap-2 mb-3">
                                <CheckCircle2 className="h-5 w-5 text-green-600" />
                                <h3 className="font-bold text-green-900">Your Recharge PINs</h3>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="border-b border-green-200">
                                            <th className="text-left py-2 px-3 font-semibold text-green-900">#</th>
                                            <th className="text-left py-2 px-3 font-semibold text-green-900">Network PIN</th>
                                            <th className="text-left py-2 px-3 font-semibold text-green-900">Serial Number</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {purchasedPins.map((pin, index) => (
                                            <tr key={index} className="border-b border-green-100">
                                                <td className="py-2 px-3 text-green-800">{index + 1}</td>
                                                <td className="py-2 px-3 font-mono text-green-900 font-semibold">{String(pin.pin || '').trim()}</td>
                                                <td className="py-2 px-3 font-mono text-green-900">{String(pin.serial || pin.serial_number || '').trim()}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <p className="text-xs text-green-700 mt-3">
                                💡 Please save these details. You can also find them in your transaction history. Keep these PINs private until they are sold or redeemed.
                            </p>
                        </div>
                    )}

                    {/* Submit Button */}
                    <div className="flex gap-3">
                        <button
                            type="submit"
                            disabled={loading || !selectedService}
                            className="flex-1 py-4 bg-green-600 text-white rounded-xl font-bold text-lg hover:bg-green-700 transition-colors disabled:opacity-70 flex items-center justify-center gap-2"
                        >
                            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Buy Now'}
                        </button>
                        <button
                            type="button"
                            onClick={handleBiometricPurchase}
                            disabled={loading || !selectedService || !biometricSupported}
                            className={`shrink-0 inline-flex h-14 w-14 items-center justify-center rounded-xl border ${biometricSupported ? 'border-green-200 bg-green-50 text-green-600 hover:bg-green-100' : 'border-gray-200 bg-gray-100 text-gray-400'} transition-colors disabled:opacity-70`}
                            aria-label="Use fingerprint to buy"
                            title={biometricSupported ? 'Use fingerprint to buy' : biometricSupportMessage || 'Fingerprint not available'}
                        >
                            <Fingerprint className="h-5 w-5" />
                        </button>
                    </div>
                    {!biometricSupported && biometricSupportMessage && (
                        <p className="mt-2 text-xs text-gray-500">{biometricSupportMessage}</p>
                    )}

                </form>
            </div>
            {PinDialog}
        </div>
    );
}
