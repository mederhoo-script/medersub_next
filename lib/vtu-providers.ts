import { randomBytes } from 'crypto';
import { inlomax, publicInlomax } from '@/lib/inlomax';
import { supabaseAdmin } from '@/lib/supabase-admin';

export type VtuServiceType = 'AIRTIME' | 'DATA' | 'CABLE' | 'ELECTRICITY' | 'EDUCATION' | 'RECHARGE_PIN';

export type VtuProviderConfig = {
    globalProvider: string;
    enabledProviders: string[];
    routes: Record<string, Record<string, string[]>>;
    providerProfit?: Record<string, number>;
    providerAirtimeProfit?: Record<string, number>;
    providerDataProfit?: Record<string, Record<string, Record<string, number>>>;
};

type PurchaseInput = {
    serviceType: VtuServiceType;
    network?: string;
    serviceID: string;
    providerServiceID?: string;
    mobileNumber: string;
    amount?: number;
    meterType?: number;
    quantity?: number;
    requestId?: string;
    portedNumber?: boolean;
    businessName?: string;
    phone?: string;
    /** Use the API-safe Inlomax wrapper so transport failures remain pending. */
    publicApi?: boolean;
};

const DEFAULT_CONFIG: VtuProviderConfig = {
    globalProvider: 'inlomax',
    enabledProviders: ['inlomax'],
    routes: {},
};

export function generatedVtuReference(serviceType: string) {
    return `MS-${serviceType}-${Date.now()}-${randomBytes(4).toString('hex')}`;
}

export function normalizeVtuProviderConfig(value: unknown): VtuProviderConfig {
    if (!value || typeof value !== 'object') return DEFAULT_CONFIG;
    const input = value as Partial<VtuProviderConfig>;
    const enabledProviders: string[] = ['inlomax'];
    if (Array.isArray(input.enabledProviders)) {
        for (const provider of input.enabledProviders) {
            if ((provider === 'inlomax' || provider === 'smeapi' || provider === 'billam') && !enabledProviders.includes(provider)) enabledProviders.push(provider);
        }
    }
    const requestedGlobal = String(input.globalProvider || '').toLowerCase();
    const globalProvider = enabledProviders.includes(requestedGlobal) ? requestedGlobal : 'inlomax';
    const routes: Record<string, Record<string, string[]>> = {};
    if (input.routes && typeof input.routes === 'object') {
        for (const serviceType of ['AIRTIME', 'DATA', 'CABLE', 'ELECTRICITY', 'EDUCATION'] as VtuServiceType[]) {
            const serviceRoutes = (input.routes as Record<string, unknown>)[serviceType];
            if (!serviceRoutes || typeof serviceRoutes !== 'object') continue;
            routes[serviceType] = {};
            for (const [network, providerValue] of Object.entries(serviceRoutes)) {
                const providers = (Array.isArray(providerValue) ? providerValue : [providerValue])
                    .filter((provider): provider is string => typeof provider === 'string')
                    .map((provider) => provider.toLowerCase())
                    .filter((provider, index, list) => enabledProviders.includes(provider) && list.indexOf(provider) === index);
                if (providers.length) routes[serviceType][network.toUpperCase()] = providers;
            }
        }
    }
    return {
        globalProvider,
        enabledProviders,
        routes,
        providerDataProfit: input.providerDataProfit && typeof input.providerDataProfit === 'object' ? input.providerDataProfit : {},
        providerAirtimeProfit: input.providerAirtimeProfit && typeof input.providerAirtimeProfit === 'object'
            ? Object.fromEntries(Object.entries(input.providerAirtimeProfit).filter(([provider, value]) => enabledProviders.includes(provider) && Number.isFinite(Number(value))).map(([provider, value]) => [provider, Math.max(0, Number(value))]))
            : (input.providerProfit && typeof input.providerProfit === 'object' ? input.providerProfit : {}),
        providerProfit: input.providerProfit && typeof input.providerProfit === 'object'
            ? Object.fromEntries(Object.entries(input.providerProfit).filter(([provider, value]) => enabledProviders.includes(provider) && Number.isFinite(Number(value))).map(([provider, value]) => [provider, Math.max(0, Number(value))]))
            : {},
    } as VtuProviderConfig;
}

export function selectVtuProviders(config: VtuProviderConfig, serviceType: VtuServiceType, network?: string) {
    const selected = network ? config.routes[serviceType]?.[network.toUpperCase()] : undefined;
    if (selected?.length) return selected.filter((provider) => config.enabledProviders.includes(provider));
    if (serviceType === 'EDUCATION') return ['inlomax'];
    if ((serviceType === 'CABLE' || serviceType === 'ELECTRICITY') && config.globalProvider === 'smeapi') return ['inlomax'];
    return [config.enabledProviders.includes(config.globalProvider) ? config.globalProvider : 'inlomax'];
}
export function selectVtuProvider(config: VtuProviderConfig, serviceType: VtuServiceType, network?: string) {
    return selectVtuProviders(config, serviceType, network)[0] || 'inlomax';
}

async function requestSmeApi(endpoint: string, payload: Record<string, unknown>) {
    const apiKey = process.env.SMEAPI_API_KEY;
    if (!apiKey) return { status: 'error', message: 'SMEAPI is not configured on the server.' };
    const response = await fetch(`https://smeapi.com.ng/api/${endpoint}/`, {
        method: 'POST',
        headers: { Authorization: `Token ${apiKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
        cache: 'no-store',
    });
    const result = await response.json().catch(() => ({ status: 'error', message: 'SMEAPI returned an invalid response.' }));
    if (response.status === 202) return { ...result, status: 'processing' };
    return result;
}

function billamNetworkName(network?: string) {
    const normalized = normalizeNetworkName(network);
    return normalized === 'T2MOBILE' ? '9MOBILE' : normalized;
}

export function normalizeNetworkName(network?: string) {
    const value = String(network ?? '').trim().replace(/[_\-\s]+/g, '').toUpperCase();
    if (!value) return '';
    if (value.includes('T2MOBILE') || value.includes('9MOBILE') || value.includes('9MO') || value.includes('T2M')) return 'T2MOBILE';
    return value;
}

function smeNetworkId(network?: string) {
    const normalized = normalizeNetworkName(network);
    return ({ MTN: 1, GLO: 2, T2MOBILE: 3, AIRTEL: 4 } as Record<string, number>)[normalized || ''];
}

export async function purchaseWithVtuProvider(provider: string, input: PurchaseInput) {
    if (input.serviceType === 'RECHARGE_PIN') {
        const quantity = Number(input.quantity || 1);
        const denomination = Number(input.serviceID);
        const network = String(input.network || '').toUpperCase();
        if (!['MTN', 'AIRTEL', 'GLO', '9MOBILE'].includes(network) || ![100, 200, 500, 1000].includes(denomination) || !Number.isInteger(quantity) || quantity < 1 || quantity > 60) {
            return { status: 'error', message: 'Choose a supported network and denomination, and enter a quantity from 1 to 60.' };
        }
        const idempotencyKey = String(input.requestId || generatedVtuReference('RECHARGE-PIN')).replace(/[^a-zA-Z0-9-]/g, '-').slice(0, 120);
        return requestBillam('reseller-recharge-pin-purchase.php', { method: 'POST', body: { network, denomination, quantity, ...(input.businessName ? { business_name: input.businessName } : {}), idempotency_key: idempotencyKey } });
    }

    if (provider === 'billam') {
        const idempotency_key = await billamIdempotencyKey(input);
        if (input.serviceType === 'AIRTIME') {
            return requestBillam('reseller-airtime-purchase.php', { method: 'POST', body: { network: billamNetworkName(input.network), phone: input.mobileNumber, amount: Number(input.amount || 0), idempotency_key } });
        }
        if (input.serviceType === 'DATA') {
            const planId = String(input.providerServiceID || input.serviceID || '').trim();
            if (!planId) return { status: 'error', message: 'Billam data-plan ID is missing. Refresh the data plans and try again.' };
            const billamPlanId: string | number = /^\\d+$/.test(planId) ? Number(planId) : planId;
            return requestBillam('reseller-purchase.php', { method: 'POST', body: { plan_id: billamPlanId, phone: input.mobileNumber, idempotency_key } });
        }
        if (input.serviceType === 'CABLE') {
            return requestBillam('reseller-cable-purchase.php', { method: 'POST', body: { provider: String(input.network || '').toUpperCase(), decoder: input.mobileNumber, service_code: input.providerServiceID || input.serviceID, ...(input.phone ? { phone: input.phone } : {}), idempotency_key } });
        }
        if (input.serviceType === 'ELECTRICITY') {
            return requestBillam('reseller-electricity-purchase.php', { method: 'POST', body: { disco: String(input.network || '').toUpperCase(), meter_type: input.meterType === 2 ? 'POSTPAID' : 'PREPAID', meter_number: input.mobileNumber, amount: Number(input.amount || 0), idempotency_key } });
        }
        return { status: 'error', message: `Billam routing is not available for ${input.serviceType}.` };
    }

    if (provider === 'inlomax') {
        if (input.publicApi) {
            if (input.serviceType === 'AIRTIME') return publicInlomax.purchaseAirtime(input.mobileNumber, input.amount || 0, input.serviceID, input.requestId || generatedVtuReference(input.serviceType));
            if (input.serviceType === 'DATA') return publicInlomax.purchaseData(input.mobileNumber, input.serviceID, input.requestId || generatedVtuReference(input.serviceType));
            if (input.serviceType === 'CABLE') return publicInlomax.purchaseCable(input.mobileNumber, input.serviceID, input.requestId || generatedVtuReference(input.serviceType));
            if (input.serviceType === 'ELECTRICITY') return publicInlomax.payElectricity(input.mobileNumber, input.serviceID, input.meterType || 1, input.amount || 0, input.requestId || generatedVtuReference(input.serviceType));
            if (input.serviceType === 'EDUCATION') return publicInlomax.purchaseEducation(input.serviceID, input.quantity || 1, input.requestId || generatedVtuReference(input.serviceType));
        }
        if (input.serviceType === 'AIRTIME') return inlomax.purchaseAirtime(input.mobileNumber, input.amount || 0, input.serviceID, input.requestId);
        if (input.serviceType === 'DATA') return inlomax.purchaseData(input.mobileNumber, input.serviceID, input.requestId || generatedVtuReference(input.serviceType));
        if (input.serviceType === 'CABLE') return inlomax.purchaseCable(input.mobileNumber, input.serviceID, input.requestId);
        if (input.serviceType === 'ELECTRICITY') return inlomax.payElectricity(input.mobileNumber, input.serviceID, input.meterType || 1, input.amount || 0, input.requestId);
        if (input.serviceType === 'EDUCATION') return inlomax.purchaseEducation(input.serviceID, input.quantity || 1, input.requestId);
        return { status: 'error', message: 'Recharge PIN purchases must use the Billam provider.' };
    }

    const network = smeNetworkId(input.network);
    if (!network) return { status: 'error', message: `SMEAPI does not support network ${input.network || 'unknown'}.` };
    const ref = generatedVtuReference(input.serviceType);
    if (input.serviceType === 'AIRTIME') return requestSmeApi('airtime', {
        network,
        phone: input.mobileNumber,
        amount: input.amount,
        ported_number: input.portedNumber ?? true,
        ref: input.requestId || ref,
    });
    if (input.serviceType === 'DATA') {
        const dataPlanID = input.providerServiceID || input.serviceID;
        if (!dataPlanID) return { status: 'error', message: 'SMEAPI data-plan mapping is not configured for this product.' };
        return requestSmeApi('data', {
            network,
            data_plan: dataPlanID,
            phone: input.mobileNumber,
            ported_number: input.portedNumber ?? true,
            ref: input.requestId || ref,
        });
    }
    return { status: 'error', message: `SMEAPI routing is not configured for ${input.serviceType}.` };
}

export async function purchaseWithVtuProviders(providers: string[], input: PurchaseInput) {
    const ordered = [...new Set(providers)].filter(Boolean);
    if (!ordered.length) return { status: 'error', message: 'No supplier is configured for this network.' };
    let last: any = null;
    for (const provider of ordered) {
        const result = await purchaseWithVtuProvider(provider, input);
        if (result.status === 'success' || result.status === 'pending') return { ...result, selectedProvider: provider };
        last = { ...result, selectedProvider: provider };
        // Fail over only for explicit request rejection. Never retry after an
        // ambiguous timeout/server failure because the supplier may have billed.
        if (input.serviceType !== 'AIRTIME' || ![400, 401, 402, 403, 404, 422].includes(Number(result.httpStatus))) break;
    }
    return last || { status: 'error', message: 'All configured suppliers rejected this purchase.' };
}

export async function getSmeApiDataPlans() {
    const apiKey = process.env.SMEAPI_API_KEY;
    if (!apiKey) return null;
    const response = await fetch('https://smeapi.com.ng/api/dataplans/', {
        headers: { Authorization: `Token ${apiKey}`, Accept: 'application/json' },
        cache: 'no-store',
    });
    if (!response.ok) return null;
    return response.json().catch(() => null);
}

/** Builds the service catalog using the provider routes configured by an admin. */
async function getBillamApiKey(): Promise<string | null> {
    const { data, error } = await supabaseAdmin.rpc('supplier_provider_credentials');
    if (error || !Array.isArray(data)) return null;
    const billam = data.find((item: any) => item?.provider_id === 'billam' && item?.enabled === true);
    const key = billam?.secrets?.api_key;
    return typeof key === 'string' && key.trim() ? key.trim() : null;
}

async function requestBillam(endpoint: string, options: { method?: 'GET' | 'POST'; body?: Record<string, unknown> } = {}) {
    const apiKey = await getBillamApiKey();
    if (!apiKey) return { status: 'error', message: 'Billam is not configured. Ask an administrator to connect the Billam API key in Supplier Price Intelligence.' };
    const response = await fetch(`https://billam.com.ng/api/${endpoint}`, {
        method: options.method || 'GET',
        headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
        ...(options.body ? { body: JSON.stringify(options.body) } : {}),
        cache: 'no-store',
        signal: AbortSignal.timeout(20000),
    });
    const result = await response.json().catch(() => ({ success: false, error: 'Billam returned an invalid response.' }));
    // Billam's reseller API nests the authoritative order state and order_uid
    // under { order: { status, order_uid } }; the top-level success flag only
    // confirms that the API request was accepted.
    const order = result?.order && typeof result.order === 'object' ? result.order : result?.data?.order;
    const providerStatus = String(order?.status || result?.status || '').trim().toLowerCase();
    const pendingStatuses = ['pending', 'processing', 'queued'];
    const failedStatuses = ['error', 'failed', 'fail', 'failure', 'rejected', 'cancelled', 'canceled', 'expired', 'released'];
    const providerErrorCode = String(result?.error || result?.data?.error || '').trim().toLowerCase();
    const providerOrderUid = result?.order_uid || result?.data?.order_uid || order?.order_uid || null;
    const providerRefunded = result?.refunded === true || result?.data?.refunded === true;

    if (providerErrorCode === 'all_providers_unavailable') {
        return {
            status: 'error',
            code: providerErrorCode,
            refunded: providerRefunded,
            order_uid: providerOrderUid,
            message: providerRefunded
                ? 'Billam could not complete this purchase because its upstream suppliers are temporarily unavailable. Billam reports that the order was refunded. Check your MederSub wallet and transaction history before trying again.'
                : 'Billam could not complete this purchase because its upstream suppliers are temporarily unavailable. The refund is not confirmed yet. Check your transaction history and contact support before trying again.',
            data: result,
            httpStatus: response.status,
        };
    }
    if (response.status === 202 || pendingStatuses.includes(providerStatus) || result?.error === 'purchase_processing') {
        return { status: 'pending', message: String(result?.message || 'Your Billam order is being processed. Do not submit it again; check transaction history for updates.'), data: result, httpStatus: response.status };
    }
    if (!response.ok || result?.success === false || result?.data?.success === false || failedStatuses.includes(providerStatus)) {
        return {
            status: 'error',
            message: String(result?.message || order?.message || result?.error || result?.detail || `Billam request failed (HTTP ${response.status}).`),
            data: result,
            httpStatus: response.status,
        };
    }
    return { status: 'success', message: String(result?.message || order?.message || 'Billam purchase completed.'), data: result, httpStatus: response.status };
}

export async function getBillamWallet() {
    const result = await requestBillam('reseller-wallet.php');
    if (result.status !== 'success') return result;
    const wallet = (result.data as Record<string, unknown>)?.wallet as Record<string, unknown> | undefined;
    return {
        status: 'success',
        data: {
            currency: String(wallet?.currency || 'NGN'),
            available: Number(wallet?.available ?? 0),
            held: Number(wallet?.held ?? 0),
            status: String(wallet?.status || 'unknown'),
        },
    };
}

export async function getBillamRechargePinOrder(orderUid: string) {
    if (!/^RPR_[A-Za-z0-9_-]{8,100}$/.test(orderUid)) return { status: 'error', message: 'Invalid Billam recharge PIN order ID.' };
    return requestBillam('reseller-recharge-pin-order.php?order_uid=' + encodeURIComponent(orderUid));
}


async function billamIdempotencyKey(input: PurchaseInput) {
    return String(input.requestId || generatedVtuReference(input.serviceType)).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
}

function billamCatalogueRows(value: any, depth = 0): any[] {
    if (Array.isArray(value)) return value.filter((item) => item && typeof item === 'object');
    if (!value || typeof value !== 'object' || depth > 4) return [];
    for (const key of ['plans', 'dataPlans', 'data_plans', 'products', 'bundles', 'results', 'items', 'data', 'pricing']) {
        if (value[key] !== undefined) {
            const found = billamCatalogueRows(value[key], depth + 1);
            if (found.length) return found;
        }
    }
    return [];
}

export async function getBillamDataPlans(network?: string) {
    const suffix = network ? '?network=' + encodeURIComponent(billamNetworkName(network)) : '';
    const result = await requestBillam('reseller-plans.php' + suffix);
    if (result.status !== 'success') return [];
    const payload = result.data as Record<string, unknown>;
    const plans = billamCatalogueRows(payload);
    return plans.flatMap((plan: any) => {
        const id = String(plan?.plan_id ?? plan?.id ?? plan?.planId ?? '').trim();
        const net = normalizeNetworkName(String(plan?.network || plan?.network_name || plan?.operator || plan?.provider_name || plan?.biller || ''));
        // Match the real supplier-price comparison fields, including reseller_cost/cost_price.
        const price = Number(plan?.reseller_price ?? plan?.effective_price ?? plan?.reseller_cost ?? plan?.cost_price ?? plan?.selling_price ?? plan?.sellingPrice ?? plan?.price ?? plan?.amount);
        if (!id || !net || !Number.isFinite(price) || price <= 0) return [];
        const rawName = String(plan?.name || plan?.plan_name || plan?.planName || plan?.product_name || plan?.title || plan?.bundle_name || plan?.description || '').trim();
        const rawSize = String(plan?.size || plan?.data_size || plan?.volume || plan?.data || plan?.bundle || '').trim();
        // Keep the data size in the visible plan name so provider-specific size margins
        // can be resolved even when Billam returns a generic name such as "Special Data".
        const hasSize = /\d+(?:\.\d+)?\s*(?:mb|gb|tb)\b/i.test(rawName);
        const dataPlan = [rawName || rawSize || 'Data plan', !hasSize && rawSize && rawName ? rawSize : ''].filter(Boolean).join(' ');
        return [{
            serviceID: id,
            providerServiceID: id,
            network: net,
            dataPlan,
            dataType: String(plan?.plan_type || plan?.planType || plan?.data_type || plan?.dataType || plan?.type || plan?.category || 'DATA'),
            validity: String(plan?.validity || plan?.duration || plan?.validity_text || plan?.expiry || ''),
            amount: price,
            provider: 'billam',
        }];
    });
}

export async function getBillamAirtimeNetworks() {
    const result = await requestBillam('reseller-airtime-networks.php');
    if (result.status !== 'success') return [];
    const payload = result.data as Record<string, unknown>;
    return Array.isArray(payload?.networks) ? payload.networks : [];
}

export function calculateBillamAirtimeSplit(discountPercent: number) {
    const discount = Math.max(0, Number(discountPercent) || 0);
    // Keep half for platform profit, rounded up to the nearest 0.5 percentage point.
    const profitPercent = Math.ceil((discount / 2) * 2) / 2;
    return { profitPercent, customerDiscountPercent: Math.max(0, discount - profitPercent) };
}

export async function getBillamAirtimeRate(network?: string) {
    const normalized = normalizeNetworkName(network);
    const rates = await getBillamAirtimeNetworks();
    const rate = rates.find((item: any) => normalizeNetworkName(item?.network || item?.name) === normalized);
    const discountPercent = Number(rate?.discount_percent);
    if (!rate || !Number.isFinite(discountPercent) || discountPercent < 0) return null;
    return {
        ...calculateBillamAirtimeSplit(discountPercent),
        discountPercent,
        minAmount: Number(rate.min_amount || 0),
        maxAmount: Number(rate.max_amount || 0),
    };
}

export async function getBillamCablePlans() {
    const result = await requestBillam('reseller-cable-plans.php');
    if (result.status !== 'success') return [];
    const payload = result.data as Record<string, unknown>;
    const providers = Array.isArray(payload?.providers) ? payload.providers : [];
    const packages = await Promise.all(providers.map(async (item: any) => {
        const provider = String(item?.provider || item?.code || item?.id || '').toUpperCase();
        if (!provider) return [];
        const plansResult = await requestBillam('reseller-cable-plans.php?provider=' + encodeURIComponent(provider));
        if (plansResult.status !== 'success') return [];
        const planPayload = plansResult.data as Record<string, unknown>;
        const plans = Array.isArray(planPayload?.plans) ? planPayload.plans : [];
        return plans.flatMap((plan: any) => {
            const serviceID = String(plan?.service_code || plan?.serviceCode || plan?.plan_id || '');
            const price = Number(plan?.reseller_price ?? plan?.effective_price ?? plan?.price ?? plan?.amount);
            if (!serviceID || !Number.isFinite(price) || price <= 0) return [];
            return [{ cable: provider, serviceID, cablePlan: String(plan?.package_name || plan?.name || plan?.plan_name || serviceID), amount: price, provider: 'billam', providerServiceID: serviceID }];
        });
    }));
    return packages.flat();
}

export async function getBillamElectricityProviders() {
    const result = await requestBillam('reseller-electricity-providers.php');
    if (result.status !== 'success') return [];
    const payload = result.data as Record<string, unknown>;
    const providers = Array.isArray(payload?.providers) ? payload.providers : [];
    return providers.map((item: any) => ({
        disco: String(item?.code || ''),
        name: String(item?.name || item?.code || ''),
        serviceID: String(item?.code || ''),
        meterTypes: Array.isArray(item?.meter_types) ? item.meter_types : ['PREPAID', 'POSTPAID'],
        minAmount: Number(item?.min_amount || 100),
        maxAmount: Number(item?.max_amount || 50000),
        provider: 'billam',
    })).filter((item: any) => item.serviceID);
}

export async function validateBillamCable(provider: string, decoder: string) {
    return requestBillam('reseller-cable-validate.php', { method: 'POST', body: { provider: provider.toUpperCase(), decoder } });
}

export async function validateBillamMeter(disco: string, meterNumber: string, meterType: number) {
    return requestBillam('reseller-electricity-validate.php', { method: 'POST', body: { disco: disco.toUpperCase(), meter_type: meterType === 2 ? 'POSTPAID' : 'PREPAID', meter_number: meterNumber } });
}

export async function getBillamOrder(orderUid: string) {
    if (!/^RS[A-Z]_[A-Za-z0-9_-]{8,100}$/.test(orderUid)) return { status: 'error', message: 'Invalid Billam order ID.' };
    return requestBillam('reseller-order-status.php?order_uid=' + encodeURIComponent(orderUid));
}

export async function getBillamRechargePinPlans() {
    const result = await requestBillam('reseller-recharge-pin-plans.php');
    if (result.status !== 'success') return null;
    const payload = result.data as Record<string, unknown>;
    const plans = Array.isArray(payload?.plans) ? payload.plans : [];
    return plans.flatMap((plan: any) => {
        const network = String(plan?.network || '').trim().toUpperCase();
        const denomination = Number(plan?.denomination);
        const unitPrice = Number(plan?.unit_price);
        if (!['MTN', 'AIRTEL', 'GLO', '9MOBILE'].includes(network) || ![100, 200, 500, 1000].includes(denomination) || !Number.isFinite(unitPrice) || unitPrice <= 0) return [];
        return [{ serviceID: String(denomination), network, denomination, amount: String(unitPrice), faceValue: denomination, discountPercent: Number(plan.discount_percent || 0), minQuantity: Math.max(1, Number(plan.min_quantity || 1)), maxQuantity: Math.min(60, Number(plan.max_quantity || 60)), provider: 'billam' }];
    });
}

export async function getConfiguredServices(options: { allowPartialCatalog?: boolean; includeRechargePinPlans?: boolean } = {}) {
    const data = await inlomax.getServices();
    const inlomaxAvailable = Boolean(data && typeof data === 'object' && (data as any).status !== 'error' && (data as any).data && typeof (data as any).data === 'object');
    if (!inlomaxAvailable && options.allowPartialCatalog && data && typeof data === 'object') {
        (data as any).data = { airtime: [], dataPlans: [], cablePlans: [], electricity: [], education: [] };
    }
    const { data: providerSetting } = await supabaseAdmin.from('system_settings').select('value').eq('key', 'vtu_provider_config').maybeSingle();
    const providerConfig = normalizeVtuProviderConfig(providerSetting?.value);
    const networks = ['MTN', 'GLO', 'AIRTEL', 'T2MOBILE'];
    const allSelected = (type: VtuServiceType) => networks.flatMap((network) => selectVtuProviders(providerConfig, type, network));
    const selectedDataProviders = [...new Set(allSelected('DATA'))];
    const selectedAirtimeProviders = [...new Set(allSelected('AIRTIME'))];
    const selectedCableProviders = selectVtuProviders(providerConfig, 'CABLE');
    const selectedElectricityProviders = selectVtuProviders(providerConfig, 'ELECTRICITY');
    const [smeApiDataPlans, billamDataByNetwork, billamAirtimeNetworks, billamCablePlans, billamElectricity, rechargePinPlans] = await Promise.all([
        selectedDataProviders.includes('smeapi') ? getSmeApiDataPlans() : Promise.resolve(null),
        Promise.all(networks.filter((network) => selectVtuProviders(providerConfig, 'DATA', network).includes('billam')).map((network) => getBillamDataPlans(network))),
        selectedAirtimeProviders.includes('billam') ? getBillamAirtimeNetworks() : Promise.resolve([]),
        selectedCableProviders.includes('billam') ? getBillamCablePlans() : Promise.resolve(null),
        selectedElectricityProviders.includes('billam') ? getBillamElectricityProviders() : Promise.resolve(null),
        options.includeRechargePinPlans === false || !providerConfig.enabledProviders.includes('billam') ? Promise.resolve(null) : getBillamRechargePinPlans(),
    ]);
    const inlomaxPlans = Array.isArray(data?.data?.dataPlans) ? data.data.dataPlans : [];
    const smeApiPlans = normalizeSmeApiDataPlans(smeApiDataPlans).map((plan: any) => ({ ...plan, provider: 'smeapi' }));
    const billamPlans = billamDataByNetwork.flat().map((plan: any) => ({ ...plan, provider: 'billam' }));
    if (data?.data) {
        data.data.dataPlans = networks.flatMap((network) => {
            const providers = selectVtuProviders(providerConfig, 'DATA', network);
            return providers.flatMap((provider) => {
                if (provider === 'smeapi') return smeApiPlans.filter((plan: any) => normalizeNetworkName(plan.network) === network);
                if (provider === 'billam') return billamPlans.filter((plan: any) => normalizeNetworkName(plan.network) === network);
                return inlomaxPlans.filter((plan: any) => normalizeNetworkName(plan.network) === network).map((plan: any) => ({ ...plan, provider: 'inlomax' }));
            });
        });
        if (billamCablePlans) {
            const existing = Array.isArray(data.data.cablePlans) ? data.data.cablePlans.map((plan: any) => ({ ...plan, provider: 'inlomax' })) : [];
            data.data.cablePlans = selectedCableProviders.flatMap((provider) => provider === 'billam' ? billamCablePlans : provider === 'inlomax' ? existing : []);
        } else if (Array.isArray(data.data.cablePlans)) {
            data.data.cablePlans = data.data.cablePlans.map((plan: any) => ({ ...plan, provider: 'inlomax' }));
        }
        if (billamElectricity) {
            const existing = Array.isArray(data.data.electricity) ? data.data.electricity.map((item: any) => ({ ...item, provider: 'inlomax' })) : [];
            data.data.electricity = selectedElectricityProviders.flatMap((provider) => provider === 'billam' ? billamElectricity : provider === 'inlomax' ? existing : []);
        } else if (Array.isArray(data.data.electricity)) {
            data.data.electricity = data.data.electricity.map((item: any) => ({ ...item, provider: 'inlomax' }));
        }
        data.data.providerConfig = providerConfig;
        data.data.rechargePinPlans = rechargePinPlans || [];
        data.data.billamAirtimeNetworks = billamAirtimeNetworks || [];
    } else if (data && typeof data === 'object') {
        data.data = { rechargePinPlans: rechargePinPlans || [], providerConfig, billamAirtimeNetworks: billamAirtimeNetworks || [] };
    }
    // The public catalogue can still serve independently configured suppliers when Inlomax is temporarily unavailable.
    // Keep the default dashboard behavior unchanged; partial responses are opt-in for the public API only.
    if (!inlomaxAvailable && options.allowPartialCatalog && data && typeof data === 'object') {
        const partial = (data as any).data || {};
        const hasAvailableServices = ['dataPlans', 'cablePlans', 'electricity', 'education', 'rechargePinPlans', 'billamAirtimeNetworks']
            .some((key) => Array.isArray(partial[key]) && partial[key].length > 0);
        if (hasAvailableServices) {
            (data as any).status = 'success';
            (data as any).message = 'Available supplier services fetched successfully';
        } else {
            delete (data as any).data;
        }
    }
    return data;
}

type PublicProviderResolution = {
    provider: string;
    network?: string;
    providerServiceID?: string;
};

/** Resolves a public API purchase from server configuration and catalog data. */
export async function resolvePublicProvider(serviceType: VtuServiceType, serviceID: string, network?: string): Promise<PublicProviderResolution | null> {
    const { data: providerSetting } = await supabaseAdmin
        .from('system_settings')
        .select('value')
        .eq('key', 'vtu_provider_config')
        .maybeSingle();
    const providerConfig = normalizeVtuProviderConfig(providerSetting?.value);
    const normalizedNetwork = normalizeNetworkName(network);

    if (serviceType === 'DATA') {
        const catalog = await getConfiguredServices();
        const plans = Array.isArray(catalog?.data?.dataPlans) ? catalog.data.dataPlans : [];
        const matches = plans.filter((plan: { serviceID?: unknown; network?: string }) => String(plan.serviceID) === serviceID && (!normalizedNetwork || normalizeNetworkName(plan.network) === normalizedNetwork));
        if (matches.length !== 1) return null;
        const plan = matches[0] as { provider?: string; providerServiceID?: string; network?: string; serviceID?: string };
        const selectedNetwork = normalizeNetworkName(plan.network);
        return {
            provider: plan.provider || selectVtuProvider(providerConfig, serviceType, selectedNetwork),
            network: selectedNetwork,
            providerServiceID: plan.providerServiceID || plan.serviceID,
        };
    }

    if (normalizedNetwork) {
        return { provider: selectVtuProvider(providerConfig, serviceType, normalizedNetwork), network: normalizedNetwork };
    }

    if (serviceType === 'AIRTIME') {
        const networkByServiceID: Record<string, string> = { '1': 'MTN', '2': 'AIRTEL', '3': 'GLO', '4': 'T2MOBILE' };
        const knownNetwork = networkByServiceID[serviceID];
        if (knownNetwork) return { provider: selectVtuProvider(providerConfig, serviceType, knownNetwork), network: knownNetwork };
        const providers = ['MTN', 'AIRTEL', 'GLO', 'T2MOBILE'].map((item) => selectVtuProvider(providerConfig, serviceType, item));
        if (new Set(providers).size !== 1) return null;
        return { provider: providers[0] };
    }

    return { provider: selectVtuProvider(providerConfig, serviceType) };
}

export async function getSmeApiAccount() {
    const apiKey = process.env.SMEAPI_API_KEY;
    if (!apiKey) return { status: 'error', message: 'SMEAPI is not configured on the server.' };

    try {
        const response = await fetch('https://smeapi.com.ng/api/user/', {
            headers: { Authorization: `Token ${apiKey}`, Accept: 'application/json' },
            cache: 'no-store',
        });
        const result = await response.json().catch(() => ({ status: 'error', message: 'SMEAPI returned an invalid response.' }));
        if (!response.ok) return { status: 'error', message: result?.detail || result?.message || 'Unable to fetch SMEAPI account.' };
        return result;
    } catch (error) {
        console.error('SMEAPI account error:', error);
        return { status: 'error', message: 'Unable to connect to SMEAPI.' };
    }
}

export function normalizeSmeApiDataPlans(response: unknown) {
    const payload = response && typeof response === 'object' && !Array.isArray(response) ? response as Record<string, unknown> : {};
    const nestedData = payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
        ? payload.data as Record<string, unknown>
        : {};
    const rawPlans = Array.isArray(response)
        ? response
        : Array.isArray(payload.data)
        ? payload.data
        : Array.isArray(nestedData.data)
            ? nestedData.data
        : Array.isArray(payload.plans)
            ? payload.plans
            : Array.isArray(payload.results)
                ? payload.results
                : [];
    const networkNames: Record<string, string> = { '1': 'MTN', '2': 'GLO', '3': 'T2MOBILE', '4': 'AIRTEL' };

    return rawPlans.flatMap((rawPlan) => {
        if (!rawPlan || typeof rawPlan !== 'object') return [];
        const plan = rawPlan as Record<string, unknown>;
        const networkValue = String(plan.network ?? plan.network_id ?? plan.networkId ?? '').trim();
        const network = normalizeNetworkName(networkNames[networkValue] || networkValue);
        const providerServiceID = String(plan.id ?? plan.data_plan ?? plan.dataPlanId ?? plan.plan_id ?? '').trim();
        const dataPlan = String(plan.name ?? plan.plan_name ?? plan.dataPlan ?? plan.plan ?? plan.title ?? '').trim();
        if (!network || !providerServiceID || !dataPlan) return [];
        return [{
            serviceID: providerServiceID,
            providerServiceID,
            network,
            dataPlan,
            amount: Number(plan.amount ?? plan.price ?? plan.selling_price ?? plan.sellingPrice ?? 0),
            dataType: String(plan.dataType ?? plan.data_type ?? plan.type ?? 'SMEAPI').trim(),
            validity: String(plan.days ?? plan.validity ?? plan.duration ?? '').trim(),
            provider: 'smeapi',
        }];
    });
}