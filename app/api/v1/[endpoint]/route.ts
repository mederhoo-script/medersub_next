import { NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { publicInlomax } from '@/lib/inlomax';
import {
    getBillamAirtimeRate,
    getBillamOrder,
    getBillamRechargePinOrder,
    purchaseWithVtuProvider,
    validateBillamCable,
    validateBillamMeter,
} from '@/lib/vtu-providers';
import { customerFacingProviderResponse } from '@/lib/provider-messages';
import {
    authenticatePublicApi,
    generatedRequestId,
    requirePositiveNumber,
    requireString,
} from '@/lib/public-api';
import {
    finalizePublicApiPurchase,
    getPublicApiCatalog,
    getPublicApiGeneralSettings,
    getPublicApiTransaction,
    getPublicApiWallet,
    resolvePublicApiService,
    reservePublicApiPurchase,
} from '@/lib/public-api-v1';

export const dynamic = 'force-dynamic';

const endpoints = new Set(['services', 'balance', 'airtime', 'data', 'validatecable', 'subcable', 'validatemeter', 'payelectric', 'education', 'rechargepin', 'transaction']);
const purchases = new Set(['airtime', 'data', 'subcable', 'payelectric', 'education', 'rechargepin']);

function failed(message: string, status: number) {
    return NextResponse.json({ status: 'failed', message }, { status });
}

function publicServiceResponse(body: unknown, status: number) {
    return NextResponse.json(body, {
        status,
        headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' },
    });
}

function outcomeOf(response: unknown): 'success' | 'failed' | 'processing' {
    if (!response || typeof response !== 'object') return 'processing';
    const value = response as Record<string, any>;
    const data = value.data && typeof value.data === 'object' ? value.data as Record<string, any> : {};
    const status = String(value.status || '').trim().toLowerCase();
    const nestedStatus = String(data.order?.status || data.data?.order?.status || data.status || data.order_status || data.transaction_status || '').trim().toLowerCase();
    const message = String(value.message || value.detail || data.message || '').toLowerCase();
    // The Inlomax public wrapper labels transport failures as "failed". A lost
    // response is not proof that the supplier did not process the order.
    if (/(unable to reach|timed? out|timeout|network error|fetch failed|connection reset|socket hang up)/i.test(message)) return 'processing';

    // Some suppliers wrap an order-level pending/failed result in an outer
    // successful HTTP/API envelope. Prefer an explicit nested business status.
    if (['pending', 'processing', 'queued'].includes(nestedStatus)) return 'processing';
    if (['error', 'failed', 'fail', 'failure', 'rejected', 'cancelled', 'canceled'].includes(nestedStatus)) return 'failed';
    if (['success', 'successful', 'completed', 'complete'].includes(nestedStatus)) return 'success';

    if (['pending', 'processing', 'queued'].includes(status)) return 'processing';
    if (['error', 'failed', 'fail', 'failure', 'rejected', 'cancelled', 'canceled'].includes(status) || value.success === false) return 'failed';
    if (['success', 'successful', 'completed', 'complete'].includes(status) || value.success === true) return 'success';
    return 'processing';
}

function providerReference(response: unknown) {
    if (!response || typeof response !== 'object') return null;
    const value = response as Record<string, any>;
    const data = value.data && typeof value.data === 'object' ? value.data as Record<string, any> : {};
    const reference = data.order?.order_uid || data.data?.order?.order_uid || data.order_uid || data.reference || data.transaction_id || data.transid || data.transactionReference || data.ref || value.order_uid || value.reference;
    return typeof reference === 'string' && reference.trim() ? reference.trim() : null;
}

function reconciliationOutcome(provider: string, response: unknown): 'success' | 'failed' | 'processing' {
    if (!response || typeof response !== 'object') return 'processing';
    const value = response as Record<string, any>;
    const data = value.data && typeof value.data === 'object' ? value.data as Record<string, any> : {};
    const status = String(
        provider === 'billam'
            ? data.order?.status || data.data?.order?.status || data.status || data.order_status || data.transaction_status || ''
            : data.status || value.status || '',
    ).trim().toLowerCase();
    if (['success', 'successful', 'completed', 'complete'].includes(status)) return 'success';
    if (['failed', 'failure', 'rejected', 'cancelled', 'canceled', 'expired', 'released'].includes(status)) return 'failed';
    return 'processing';
}

function publicPlan(catalog: Awaited<ReturnType<typeof getPublicApiCatalog>>, key: string, serviceID: string) {
    const data = (catalog.response as any)?.data;
    const plans = Array.isArray(data?.[key]) ? data[key] : [];
    return plans.find((item: any) => String(item?.serviceID || '') === serviceID) || null;
}

function providerProfit(catalog: Awaited<ReturnType<typeof getPublicApiCatalog>>, provider: string, service: 'normal' | 'airtime' = 'normal') {
    if (service === 'airtime') {
        return Math.max(0, Number(catalog.providerConfig.providerAirtimeProfit?.[provider] ?? catalog.providerConfig.providerProfit?.[provider] ?? 0));
    }
    return Math.max(0, Number(catalog.providerConfig.providerProfit?.[provider] || 0));
}

async function executeWalletPurchase(input: {
    userId: string;
    requestId: string;
    charge: number;
    endpoint: string;
    serviceType: string;
    route: { provider: string; providerCode: string; serviceID: string; providerServiceID?: string; network?: string };
    meta: Record<string, unknown>;
    purchase: (providerRequestId: string) => Promise<unknown>;
}) {
    let reservation: Record<string, any>;
    try {
        reservation = await reservePublicApiPurchase({
            userId: input.userId,
            requestId: input.requestId,
            amount: Number(input.charge.toFixed(2)),
            serviceType: input.serviceType,
            provider: input.route.provider,
            meta: {
                ...input.meta,
                api_endpoint: input.endpoint,
                api_service_id: input.meta.api_service_id,
                api_provider_code: input.route.providerCode,
                service_id: input.meta.api_service_id || null,
                provider_service_id: input.meta.provider_service_id || input.route.providerServiceID || input.route.serviceID,
                mobile: input.meta.mobile || input.meta.mobile_number || input.meta.iuc_number || input.meta.meter_number || null,
                provider: input.route.provider,
                provider_status: 'processing',
                payment_source: 'wallet',
                network: input.route.network || null,
            },
        });
    } catch (error) {
        console.error('Public API wallet reservation failed:', error);
        return NextResponse.json({ status: 'failed', message: 'Unable to reserve wallet funds. Please try again.' }, { status: 503 });
    }

    if (reservation.status === 'insufficient_balance') {
        return NextResponse.json({
            status: 'failed',
            message: 'Insufficient Medersub wallet balance.',
            data: { balance: Number(reservation.balance || 0), required: Number(reservation.required || input.charge), currency: 'NGN' },
        }, { status: 402 });
    }
    if (reservation.status === 'wallet_not_found') {
        return NextResponse.json({ status: 'failed', message: 'Medersub wallet was not found for this account.' }, { status: 404 });
    }
    if (reservation.status === 'duplicate') {
        const status = String(reservation.transaction_status || '').toLowerCase();
        const normalized = status === 'success' ? 'success' : status === 'failed' ? 'failed' : 'pending';
        return NextResponse.json({
            status: normalized,
            message: normalized === 'success'
                ? 'This request was already completed. The original purchase was not repeated.'
                : normalized === 'failed'
                    ? 'This request was already processed and failed. Use a new request-id for a new purchase.'
                    : 'This request is already being processed. Do not submit it again.',
            reference: reservation.reference,
            requestId: input.requestId,
            walletBalance: Number(reservation.balance || 0),
            duplicate: true,
        }, { status: normalized === 'success' ? 200 : normalized === 'failed' ? 400 : 202 });
    }
    if (reservation.status !== 'reserved') {
        return NextResponse.json({ status: 'failed', message: 'Unable to reserve this purchase.' }, { status: 503 });
    }

    const providerRequestId = 'api-' + createHash('sha256').update(input.userId + ':' + input.requestId).digest('hex').slice(0, 40);
    let providerResponse: unknown;
    try {
        providerResponse = await input.purchase(providerRequestId);
    } catch (error) {
        // A thrown provider request may have reached the supplier. Keep the
        // reservation pending rather than risk refunding a completed purchase.
        console.error('Public API provider request ended unexpectedly:', error);
        return NextResponse.json({
            status: 'pending',
            message: 'The supplier response is uncertain. Your funds are reserved while this purchase is checked. Do not submit it again.',
            reference: reservation.reference,
            requestId: input.requestId,
            walletBalance: Number(reservation.balance || 0),
        }, { status: 202 });
    }

    const outcome = outcomeOf(providerResponse);
    const clean = customerFacingProviderResponse(providerResponse as { status?: unknown; message?: unknown }) as Record<string, any>;
    const cleanData = clean && typeof clean === 'object' ? clean.data ?? null : null;
    const message = String(clean?.message || (outcome === 'success' ? 'Purchase completed.' : outcome === 'failed' ? 'Supplier rejected the purchase.' : 'Purchase is still processing.'));
    const supplierReference = providerReference(providerResponse);

    let finalized: Record<string, any>;
    try {
        finalized = await finalizePublicApiPurchase({
            userId: input.userId,
            requestId: input.requestId,
            outcome,
            providerReference: supplierReference,
            meta: {
                message,
                provider_message: message,
                provider_status: outcome,
                provider_response: cleanData,
                result_data: cleanData,
                api_provider_code: input.route.providerCode,
            },
        });
    } catch (error) {
        console.error('Public API transaction finalization failed:', error);
        return NextResponse.json({
            status: 'pending',
            message: 'The supplier has responded, but Medersub is still saving the transaction result. Do not submit it again.',
            reference: reservation.reference,
            requestId: input.requestId,
        }, { status: 202 });
    }

    const finalOutcome = finalized.status === 'already_finalized'
        ? String(finalized.transaction_status || outcome)
        : String(finalized.status || outcome);
    const finalStatus = finalOutcome === 'success' ? 'success' : finalOutcome === 'failed' ? 'failed' : 'pending';

    return NextResponse.json({
        status: finalStatus,
        message: finalStatus === 'failed' ? message + ' Your reserved funds have been returned to your Medersub wallet.' : message,
        data: cleanData,
        reference: reservation.reference,
        providerReference: supplierReference,
        requestId: input.requestId,
        walletBalance: Number(finalized.balance ?? reservation.balance ?? 0),
        refunded: finalStatus === 'failed',
    }, { status: finalStatus === 'success' ? 200 : finalStatus === 'failed' ? 400 : 202 });
}

/** Service discovery remains public; wallet and purchase endpoints require the customer's API key. */
export async function OPTIONS(_request: Request, context: { params: Promise<{ endpoint: string }> }) {
    const { endpoint } = await context.params;
    return endpoint === 'services'
        ? new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' } })
        : new Response(null, { status: 404 });
}

async function bodyFor(request: Request): Promise<Record<string, unknown> | null> {
    try {
        const body: unknown = await request.json();
        return body && typeof body === 'object' && !Array.isArray(body) ? body as Record<string, unknown> : null;
    } catch {
        return null;
    }
}

export async function GET(request: Request, context: { params: Promise<{ endpoint: string }> }) {
    const { endpoint } = await context.params;
    if (!endpoints.has(endpoint) || !['services', 'balance'].includes(endpoint)) return failed('Endpoint not found', 404);

    if (endpoint === 'services') {
        try {
            const catalog = await getPublicApiCatalog();
            const catalogueStatus = (catalog.response as any)?.status === 'error' ? 503 : 200;
            return publicServiceResponse(catalog.response, catalogueStatus);
        } catch (error) {
            console.error('Public API catalogue failed:', error);
            return failed('Unable to load the service catalogue right now.', 503);
        }
    }

    const userId = await authenticatePublicApi(request);
    if (!userId) return failed('Invalid or missing API key', 401);
    try {
        const wallet = await getPublicApiWallet(userId);
        return NextResponse.json({ status: 'success', data: { ...wallet, currency: wallet.currency || 'NGN' } });
    } catch (error) {
        console.error('Public API wallet lookup failed:', error);
        return failed('Unable to load your Medersub wallet balance.', 503);
    }
}

export async function POST(request: Request, context: { params: Promise<{ endpoint: string }> }) {
    const { endpoint } = await context.params;
    if (!endpoints.has(endpoint) || ['services', 'balance'].includes(endpoint)) return failed('Endpoint not found', 404);

    const userId = await authenticatePublicApi(request);
    if (!userId) return failed('Invalid or missing API key', 401);

    const body = await bodyFor(request);
    if (!body) return failed('Request body must be a JSON object', 400);
    if (endpoint === 'transaction') {
        const reference = requireString(body, 'reference');
        if (!reference) return failed('reference is required', 400);
        try {
            let transaction = await getPublicApiTransaction(userId, reference);
            if (!transaction) return failed('Transaction was not found for this API account.', 404);

            const lastChecked = transaction.lastStatusCheckAt ? Date.parse(String(transaction.lastStatusCheckAt)) : 0;
            const shouldCheckSupplier = transaction.status === 'pending'
                && Boolean(transaction.providerReference)
                && Boolean(transaction.requestId)
                && Date.now() - lastChecked > 15000;

            if (shouldCheckSupplier && (transaction.provider === 'billam' || transaction.provider === 'inlomax')) {
                const checkedAt = new Date().toISOString();
                try {
                    let supplierStatus: unknown = null;
                    if (transaction.provider === 'billam' && /^RPR_/.test(String(transaction.providerReference))) {
                        supplierStatus = await getBillamRechargePinOrder(String(transaction.providerReference));
                    } else if (transaction.provider === 'billam' && /^RS[A-Z]_/.test(String(transaction.providerReference))) {
                        supplierStatus = await getBillamOrder(String(transaction.providerReference));
                    } else if (transaction.provider === 'inlomax') {
                        supplierStatus = await publicInlomax.getTransaction(String(transaction.providerReference));
                    }

                    if (supplierStatus) {
                        const outcome = reconciliationOutcome(transaction.provider, supplierStatus);
                        const clean = customerFacingProviderResponse(supplierStatus as { status?: unknown; message?: unknown }) as Record<string, any>;
                        await finalizePublicApiPurchase({
                            userId,
                            requestId: String(transaction.requestId),
                            outcome,
                            providerReference: transaction.providerReference,
                            meta: {
                                last_status_check_at: checkedAt,
                                message: String(clean?.message || 'Supplier status checked.'),
                                result_data: outcome === 'success' ? clean?.data ?? null : undefined,
                            },
                        });
                    } else {
                        await finalizePublicApiPurchase({
                            userId,
                            requestId: String(transaction.requestId),
                            outcome: 'processing',
                            providerReference: transaction.providerReference,
                            meta: { last_status_check_at: checkedAt },
                        });
                    }
                    transaction = await getPublicApiTransaction(userId, reference) || transaction;
                } catch (statusError) {
                    console.error('Public API supplier status check failed:', statusError);
                    try {
                        await finalizePublicApiPurchase({
                            userId,
                            requestId: String(transaction.requestId),
                            outcome: 'processing',
                            providerReference: transaction.providerReference,
                            meta: { last_status_check_at: checkedAt },
                        });
                        transaction = await getPublicApiTransaction(userId, reference) || transaction;
                    } catch {
                        // Keep the existing reservation and pending transaction unchanged.
                    }
                }
            }

            const publicTransaction = { ...transaction } as Record<string, any>;
            delete publicTransaction.provider;
            delete publicTransaction.lastStatusCheckAt;
            return NextResponse.json({ status: 'success', data: publicTransaction });
        } catch (error) {
            console.error('Public API transaction lookup failed:', error);
            return failed('Unable to look up this transaction right now.', 503);
        }
    }

    const serviceID = requireString(body, 'serviceID');
    const network = requireString(body, 'network') || undefined;
    if (!serviceID) return failed('A provider-prefixed serviceID from GET /api/v1/services is required.', 400);

    let catalog: Awaited<ReturnType<typeof getPublicApiCatalog>>;
    try {
        catalog = await getPublicApiCatalog();
    } catch (error) {
        console.error('Public API catalogue resolution failed:', error);
        return failed('Unable to verify the selected service right now.', 503);
    }

    const portedNumber = body.ported_number !== false;
    const isPurchase = purchases.has(endpoint);
    const suppliedRequestId = body['request-id'];
    const requestId = typeof suppliedRequestId === 'string' && suppliedRequestId.trim()
        ? suppliedRequestId.trim()
        : (isPurchase ? generatedRequestId() : undefined);
    if (requestId && (requestId.length > 160 || /[\u0000-\u001f\u007f]/.test(requestId))) {
        return failed('request-id must be 160 characters or fewer and contain no control characters.', 400);
    }
    const purchaseRequestId = requestId || generatedRequestId();

    if (endpoint === 'validatecable') {
        const iucNum = requireString(body, 'iucNum');
        if (!iucNum) return failed('iucNum is required', 400);
        const route = resolvePublicApiService(catalog, 'CABLE', serviceID, network);
        if (!route) return failed('Service ID is invalid or its provider is not selected for this service in the main platform.', 400);
        if (route.provider === 'billam') {
            if (!route.network) return failed('A cable network is required for this Billam service.', 400);
            const response = await validateBillamCable(route.network, iucNum);
            return NextResponse.json(customerFacingProviderResponse(response as { status?: unknown; message?: unknown }), { status: outcomeOf(response) === 'success' ? 200 : 400 });
        }
        if (route.provider === 'inlomax') {
            const response = await publicInlomax.validateCable(iucNum, route.serviceID);
            return NextResponse.json(customerFacingProviderResponse(response as { status?: unknown; message?: unknown }), { status: outcomeOf(response) === 'success' ? 200 : 400 });
        }
        return failed('The selected provider does not support cable validation.', 409);
    }

    if (endpoint === 'validatemeter') {
        const meterNum = requireString(body, 'meterNum');
        const meterType = requirePositiveNumber(body, 'meterType');
        if (!meterNum || !meterType) return failed('meterNum and meterType are required', 400);
        const route = resolvePublicApiService(catalog, 'ELECTRICITY', serviceID, network);
        if (!route) return failed('Service ID is invalid or its provider is not selected for this service in the main platform.', 400);
        if (route.provider === 'billam') {
            const response = await validateBillamMeter(route.network || serviceID, meterNum, meterType);
            return NextResponse.json(customerFacingProviderResponse(response as { status?: unknown; message?: unknown }), { status: outcomeOf(response) === 'success' ? 200 : 400 });
        }
        if (route.provider === 'inlomax') {
            const response = await publicInlomax.validateMeter(meterNum, route.serviceID, meterType);
            return NextResponse.json(customerFacingProviderResponse(response as { status?: unknown; message?: unknown }), { status: outcomeOf(response) === 'success' ? 200 : 400 });
        }
        return failed('The selected provider does not support electricity validation.', 409);
    }

    if (endpoint === 'airtime') {
        const mobileNumber = requireString(body, 'mobileNumber');
        const amount = requirePositiveNumber(body, 'amount');
        if (!mobileNumber || !amount) return failed('serviceID, amount, and mobileNumber are required', 400);
        const route = resolvePublicApiService(catalog, 'AIRTIME', serviceID, network);
        if (!route) return failed('Service ID is invalid or its provider is not selected for this network in the main platform.', 400);

        const general = await getPublicApiGeneralSettings();
        let discount = 0;
        const apiMarkup = Math.max(0, Number(general.public_api_airtime_markup) || 0);
        let markup = apiMarkup;
        if (route.provider === 'billam') {
            const rate = await getBillamAirtimeRate(route.network);
            if (!rate) return failed('Billam airtime rates are unavailable right now.', 503);
            const minimum = Number(rate.minAmount || 0);
            const maximum = Number(rate.maxAmount || 0);
            if (minimum > 0 && amount < minimum) return failed(`Billam's minimum ${route.network} airtime purchase is ₦${minimum.toLocaleString('en-NG')}.`, 400);
            if (maximum > 0 && amount > maximum) return failed(`Billam's maximum ${route.network} airtime purchase is ₦${maximum.toLocaleString('en-NG')}.`, 400);
            // Billam's supplier discount already contains the platform's share.
            // The customer receives only customerDiscountPercent; do not add the
            // generic provider airtime profit a second time.
            discount = amount * (Math.min(100, Math.max(0, Number(rate.customerDiscountPercent) || 0)) / 100);
        } else {
            markup += providerProfit(catalog, route.provider, 'airtime');
            const isMtnOrAirtel = route.network === 'MTN' || route.network === 'AIRTEL';
            const defaultDiscount = isMtnOrAirtel ? 1 : 2;
            const configuredDiscount = isMtnOrAirtel
                ? general.public_api_airtime_discount_mtn_airtel_percent
                : general.public_api_airtime_discount_other_percent;
            const discountPercent = Math.min(100, Math.max(0, Number(configuredDiscount ?? defaultDiscount) || 0));
            discount = amount * (discountPercent / 100);
        }
        const charge = Number((amount + markup - discount).toFixed(2));
        if (charge <= 0) return failed('The calculated purchase amount is invalid.', 400);

        return executeWalletPurchase({
            userId,
            requestId: purchaseRequestId,
            charge,
            endpoint,
            serviceType: 'AIRTIME',
            route,
            meta: { api_service_id: serviceID, provider_service_id: route.serviceID, mobile: mobileNumber, mobile_number: mobileNumber, purchase_amount: amount },
            purchase: (providerRequestId) => purchaseWithVtuProvider(route.provider, {
                serviceType: 'AIRTIME',
                network: route.network,
                serviceID: route.serviceID,
                mobileNumber,
                amount,
                requestId: providerRequestId,
                publicApi: true,
                portedNumber,
            }),
        });
    }

    if (endpoint === 'data') {
        const mobileNumber = requireString(body, 'mobileNumber');
        if (!mobileNumber) return failed('mobileNumber is required', 400);
        const route = resolvePublicApiService(catalog, 'DATA', serviceID, network);
        if (!route) return failed('Service ID is invalid, ambiguous, or its provider is not selected. Refresh GET /api/v1/services and use the prefixed serviceID.', 400);
        const plan = publicPlan(catalog, 'dataPlans', serviceID);
        if (!plan) return failed('The selected plan is no longer available. Refresh GET /api/v1/services.', 409);
        const basePrice = Number(plan.amount);
        if (!Number.isFinite(basePrice) || basePrice <= 0) return failed('The selected plan has no valid API selling price.', 409);
        const charge = Number(basePrice.toFixed(2));

        return executeWalletPurchase({
            userId,
            requestId: purchaseRequestId,
            charge,
            endpoint,
            serviceType: 'DATA',
            route,
            meta: {
                api_service_id: serviceID,
                provider_service_id: route.providerServiceID || route.serviceID,
                purchase_amount: basePrice,
                service_type: 'DATA',
                mobile: mobileNumber,
                mobile_number: mobileNumber,
                plan_name: route.plan?.dataPlan || null,
                data_plan: route.plan?.dataPlan || null,
                validity: route.plan?.validity || null,
                data_type: route.plan?.dataType || null,
            },
            purchase: (providerRequestId) => purchaseWithVtuProvider(route.provider, {
                serviceType: 'DATA',
                network: route.network,
                serviceID: route.serviceID,
                providerServiceID: route.providerServiceID,
                mobileNumber,
                requestId: providerRequestId,
                publicApi: true,
                portedNumber,
            }),
        });
    }

    if (endpoint === 'subcable') {
        const iucNum = requireString(body, 'iucNum');
        if (!iucNum) return failed('iucNum is required', 400);
        const route = resolvePublicApiService(catalog, 'CABLE', serviceID, network);
        if (!route) return failed('Service ID is invalid or its provider is not selected. Refresh GET /api/v1/services.', 400);
        const plan = publicPlan(catalog, 'cablePlans', serviceID);
        const basePrice = Number(plan?.amount);
        if (!Number.isFinite(basePrice) || basePrice <= 0) return failed('The selected cable plan has no valid API selling price.', 409);
        const general = await getPublicApiGeneralSettings();
        const apiMarkup = Math.max(0, Number(general.public_api_cable_markup) || 0);
        const charge = Number((basePrice + apiMarkup + providerProfit(catalog, route.provider)).toFixed(2));

        return executeWalletPurchase({
            userId,
            requestId: purchaseRequestId,
            charge,
            endpoint,
            serviceType: 'CABLE',
            route,
            meta: { api_service_id: serviceID, provider_service_id: route.providerServiceID || route.serviceID, iuc_number: iucNum, purchase_amount: basePrice, plan_name: plan?.cablePlan || null },
            purchase: (providerRequestId) => purchaseWithVtuProvider(route.provider, {
                serviceType: 'CABLE',
                network: route.network || network,
                serviceID: route.serviceID,
                providerServiceID: route.providerServiceID,
                mobileNumber: iucNum,
                requestId: providerRequestId,
                publicApi: true,
            }),
        });
    }

    if (endpoint === 'payelectric') {
        const meterNum = requireString(body, 'meterNum');
        const meterType = requirePositiveNumber(body, 'meterType');
        const amount = requirePositiveNumber(body, 'amount');
        if (!meterNum || !meterType || !amount) return failed('meterNum, meterType, and amount are required', 400);
        const route = resolvePublicApiService(catalog, 'ELECTRICITY', serviceID, network);
        if (!route) return failed('Service ID is invalid or its provider is not selected. Refresh GET /api/v1/services.', 400);
        if (route.provider === 'billam') {
            const minimum = Number(route.plan?.minAmount || 100);
            const maximum = Number(route.plan?.maxAmount || 50000);
            if (amount < minimum) return failed(`Billam's minimum electricity payment is ₦${minimum.toLocaleString('en-NG')}.`, 400);
            if (amount > maximum) return failed(`Billam's maximum electricity payment is ₦${maximum.toLocaleString('en-NG')}.`, 400);
        }
        const general = await getPublicApiGeneralSettings();
        const markup = providerProfit(catalog, route.provider)
            + Math.max(0, Number(general.public_api_electricity_markup) || 0);
        const discountPercent = Math.min(100, Math.max(0, Number(general.public_api_electricity_discount_percent ?? 0.5) || 0));
        const discount = route.provider === 'billam' ? 0 : amount * (discountPercent / 100);
        const charge = Number((amount + markup - discount).toFixed(2));

        return executeWalletPurchase({
            userId,
            requestId: purchaseRequestId,
            charge,
            endpoint,
            serviceType: 'ELECTRICITY',
            route,
            meta: { api_service_id: serviceID, provider_service_id: route.providerServiceID || route.serviceID, meter_number: meterNum, meter_type: meterType, purchase_amount: amount },
            purchase: (providerRequestId) => purchaseWithVtuProvider(route.provider, {
                serviceType: 'ELECTRICITY',
                network: route.network || network,
                serviceID: route.serviceID,
                providerServiceID: route.providerServiceID,
                mobileNumber: meterNum,
                meterType,
                amount,
                requestId: providerRequestId,
                publicApi: true,
            }),
        });
    }

    if (endpoint === 'rechargepin') {
        const quantity = requirePositiveNumber(body, 'quantity');
        if (!quantity || !Number.isInteger(quantity)) return failed('A whole-number quantity is required.', 400);
        const route = resolvePublicApiService(catalog, 'RECHARGE_PIN', serviceID, network);
        if (!route || route.provider !== 'billam') return failed('Recharge PIN service is unavailable or Billam is not enabled in the main platform. Refresh GET /api/v1/services.', 400);
        const plan = publicPlan(catalog, 'rechargePinPlans', serviceID);
        const unitPrice = Number(route.plan?.amount);
        const unitCharge = Number(plan?.amount);
        const minimum = Math.max(1, Number(route.plan?.minQuantity || 1));
        const maximum = Math.min(60, Number(route.plan?.maxQuantity || 60));
        if (!Number.isFinite(unitPrice) || unitPrice <= 0 || !Number.isFinite(unitCharge) || unitCharge <= 0) return failed('The selected Recharge PIN plan has no valid API selling price.', 409);
        if (quantity < minimum || quantity > maximum) return failed(`Quantity must be between ${minimum} and ${maximum} for this Recharge PIN plan.`, 400);
        const charge = Number((unitCharge * quantity).toFixed(2));
        return executeWalletPurchase({
            userId,
            requestId: purchaseRequestId,
            charge,
            endpoint,
            serviceType: 'RECHARGE_PIN',
            route,
            meta: { api_service_id: serviceID, provider_service_id: route.providerServiceID || route.serviceID, quantity, purchase_amount: unitPrice * quantity, network: route.network, denomination: Number(route.serviceID) },
            purchase: (providerRequestId) => purchaseWithVtuProvider(route.provider, {
                serviceType: 'RECHARGE_PIN',
                network: route.network,
                serviceID: route.serviceID,
                mobileNumber: '',
                quantity,
                requestId: providerRequestId,
                businessName: typeof body.businessName === 'string' ? body.businessName.trim().slice(0, 80) : undefined,
                publicApi: true,
            }),
        });
    }

    if (endpoint === 'education') {
        const quantity = requirePositiveNumber(body, 'quantity');
        if (!quantity || !Number.isInteger(quantity)) return failed('A whole-number quantity is required', 400);
        const route = resolvePublicApiService(catalog, 'EDUCATION', serviceID, network);
        if (!route) return failed('Service ID is invalid or its provider is not selected in the main platform.', 400);
        const plan = publicPlan(catalog, 'education', serviceID);
        const unitPrice = Number(plan?.amount);
        if (!Number.isFinite(unitPrice) || unitPrice <= 0) return failed('The selected education plan has no valid API selling price.', 409);
        const charge = Number(((unitPrice + providerProfit(catalog, route.provider)) * quantity).toFixed(2));

        return executeWalletPurchase({
            userId,
            requestId: purchaseRequestId,
            charge,
            endpoint,
            serviceType: 'EDUCATION',
            route,
            meta: { api_service_id: serviceID, provider_service_id: route.providerServiceID || route.serviceID, quantity, purchase_amount: unitPrice * quantity, plan_name: plan?.name || plan?.planName || plan?.service || null },
            purchase: (providerRequestId) => purchaseWithVtuProvider(route.provider, {
                serviceType: 'EDUCATION',
                serviceID: route.serviceID,
                mobileNumber: '',
                quantity,
                requestId: providerRequestId,
                publicApi: true,
            }),
        });
    }

    return failed('Endpoint not found', 404);
}
