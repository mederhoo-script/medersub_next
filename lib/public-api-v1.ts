import { supabaseAdmin } from '@/lib/supabase-admin';
import { applyServiceMarkup, publicApiPricing } from '@/lib/public-api';
import { calculateProviderDataProfit } from '@/utils/pricing';
import {
    getConfiguredServices,
    getBillamCablePlans,
    getBillamElectricityProviders,
    normalizeNetworkName,
    normalizeVtuProviderConfig,
    selectVtuProviders,
    type VtuProviderConfig,
    type VtuServiceType,
} from '@/lib/vtu-providers';

const PROVIDER_CODES: Record<string, string> = {
    inlomax: 'I',
    smeapi: 'S',
    billam: 'B',
};
const CODE_PROVIDERS = Object.fromEntries(Object.entries(PROVIDER_CODES).map(([provider, code]) => [code, provider])) as Record<string, string>;
const NETWORK_BY_AIRTIME_ID: Record<string, string> = {
    '1': 'MTN',
    '2': 'AIRTEL',
    '3': 'GLO',
    '4': 'T2MOBILE',
};

type CatalogResponse = {
    data?: Record<string, any>;
    [key: string]: any;
};

export type PublicApiCatalog = {
    response: unknown;
    raw: CatalogResponse;
    providerConfig: VtuProviderConfig;
};

export type PublicApiResolvedService = {
    provider: string;
    providerCode: string;
    serviceID: string;
    providerServiceID: string;
    network?: string;
    plan?: Record<string, any>;
};

function encodeServiceID(provider: string, serviceID: unknown, network?: string) {
    const code = PROVIDER_CODES[String(provider || '').toLowerCase()];
    const original = String(serviceID ?? '').trim();
    const normalizedNetwork = network ? normalizeNetworkName(network) : '';
    return code && original ? (normalizedNetwork ? normalizedNetwork + '-' : '') + code + (normalizedNetwork ? '-' : '_') + original : null;
}

export function decodePublicApiServiceID(value: string) {
    const input = String(value || '').trim();
    const networkMatch = input.match(/^(MTN|AIRTEL|GLO|T2MOBILE)-([ISB])-(.+)$/i);
    const legacyMatch = input.match(/^([ISB])_(.+)$/i);
    const match = networkMatch || legacyMatch;
    if (!match) return null;
    const network = networkMatch ? normalizeNetworkName(networkMatch[1]) : undefined;
    const code = (networkMatch ? networkMatch[2] : legacyMatch?.[1] || '').toUpperCase();
    const provider = CODE_PROVIDERS[code];
    const serviceID = (networkMatch ? networkMatch[3] : legacyMatch?.[2] || '').trim();
    return provider && serviceID ? { provider, providerCode: code, serviceID, network } : null;
}

function mapPublicPlans(value: unknown, defaultProvider?: string, includeNetwork = false) {
    if (!Array.isArray(value)) return value;
    return value.flatMap((rawPlan) => {
        if (!rawPlan || typeof rawPlan !== 'object') return [];
        const plan = { ...(rawPlan as Record<string, any>) };
        const provider = String(plan.provider || defaultProvider || '').toLowerCase();
        const serviceID = encodeServiceID(provider, plan.serviceID, includeNetwork ? String(plan.network || '') : undefined);
        if (!serviceID) return [];
        plan.serviceID = serviceID;
        delete plan.provider;
        delete plan.providerServiceID;
        return [plan];
    });
}

/** Build a public-only catalogue. Supplier configuration and supplier-only fields never leave the server. */
export async function getPublicApiCatalog(): Promise<PublicApiCatalog> {
    const raw = (await getConfiguredServices({ allowPartialCatalog: true, includeRechargePinPlans: true })) as CatalogResponse;
    const providerConfig = normalizeVtuProviderConfig(raw?.data?.providerConfig);
    const rawData = raw?.data;
    if (rawData && typeof rawData === 'object') {
        const cableNetworks = Object.keys(providerConfig.routes.CABLE || {});
        const electricityNetworks = Object.keys(providerConfig.routes.ELECTRICITY || {});
        const cableProviders = [...new Set([
            ...selectVtuProviders(providerConfig, 'CABLE'),
            ...cableNetworks.flatMap((network) => selectVtuProviders(providerConfig, 'CABLE', network)),
        ])];
        const electricityProviders = [...new Set([
            ...selectVtuProviders(providerConfig, 'ELECTRICITY'),
            ...electricityNetworks.flatMap((network) => selectVtuProviders(providerConfig, 'ELECTRICITY', network)),
        ])];
        const existingCable = Array.isArray(rawData.cablePlans) ? rawData.cablePlans : [];
        const existingElectricity = Array.isArray(rawData.electricity) ? rawData.electricity : [];
        const alreadyHasBillamCable = existingCable.some((plan: any) => String(plan?.provider || '').toLowerCase() === 'billam');
        const alreadyHasBillamElectricity = existingElectricity.some((plan: any) => String(plan?.provider || '').toLowerCase() === 'billam');
        const [billamCable, billamElectricity] = await Promise.all([
            cableProviders.includes('billam') && !alreadyHasBillamCable ? getBillamCablePlans() : Promise.resolve([]),
            electricityProviders.includes('billam') && !alreadyHasBillamElectricity ? getBillamElectricityProviders() : Promise.resolve([]),
        ]);
        rawData.cablePlans = [...existingCable, ...billamCable].filter((plan: any, index: number, all: any[]) => {
            const provider = String(plan?.provider || 'inlomax').toLowerCase();
            const network = String(plan?.cable || plan?.network || '').toUpperCase();
            const selected = selectVtuProviders(providerConfig, 'CABLE', network || undefined).includes(provider);
            const key = provider + ':' + String(plan?.serviceID || '') + ':' + network;
            return selected && all.findIndex((item: any) => String(item?.provider || 'inlomax').toLowerCase() + ':' + String(item?.serviceID || '') + ':' + String(item?.cable || item?.network || '').toUpperCase() === key) === index;
        });
        rawData.electricity = [...existingElectricity, ...billamElectricity].filter((plan: any, index: number, all: any[]) => {
            const provider = String(plan?.provider || 'inlomax').toLowerCase();
            const network = String(plan?.disco || plan?.network || plan?.serviceID || '').toUpperCase();
            const selected = selectVtuProviders(providerConfig, 'ELECTRICITY', network || undefined).includes(provider);
            const key = provider + ':' + String(plan?.serviceID || '') + ':' + network;
            return selected && all.findIndex((item: any) => String(item?.provider || 'inlomax').toLowerCase() + ':' + String(item?.serviceID || '') + ':' + String(item?.disco || item?.network || item?.serviceID || '').toUpperCase() === key) === index;
        });
    }
    const marked = applyServiceMarkup(raw, await publicApiPricing()) as CatalogResponse;
    const data = marked?.data;
    if (data && typeof data === 'object') {
        // Include the configured supplier-specific margin in the catalogue price.
        // Purchases debit this exact displayed API price; no second margin is added later.
        if (Array.isArray(data.dataPlans)) {
            data.dataPlans = data.dataPlans.map((item: any) => {
                const provider = String(item?.provider || '').toLowerCase();
                const amount = Number(String(item?.amount ?? '').replace(/,/g, ''));
                if (!provider || !Number.isFinite(amount)) return item;
                const supplierMargin = calculateProviderDataProfit(
                    String(item?.dataPlan || ''),
                    provider,
                    String(item?.network || ''),
                    { provider_data_profit: providerConfig.providerDataProfit },
                );
                return { ...item, amount: Number((amount + Math.max(0, Number(supplierMargin) || 0)).toFixed(2)) };
            });
        }
        data.dataPlans = mapPublicPlans(data.dataPlans, undefined, true);
        data.cablePlans = mapPublicPlans(data.cablePlans);
        data.electricity = mapPublicPlans(data.electricity);
        data.education = mapPublicPlans(data.education, 'inlomax');
        data.rechargePinPlans = mapPublicPlans(data.rechargePinPlans, 'billam', true);
        if (Array.isArray(data.rechargePinPlans)) {
            const billamProfit = Math.max(0, Number(providerConfig.providerProfit?.billam) || 0);
            data.rechargePinPlans = data.rechargePinPlans.map((plan: any) => {
                const amount = Number(String(plan?.amount ?? '').replace(/,/g, ''));
                return plan && Number.isFinite(amount) ? { ...plan, amount: Number((amount + billamProfit).toFixed(2)) } : plan;
            });
        }
        const airtimeNetworkIds: Record<string, string> = { MTN: '1', AIRTEL: '2', GLO: '3', T2MOBILE: '4' };
        data.airtimeServices = Object.entries(airtimeNetworkIds).flatMap(([network, id]) =>
            selectVtuProviders(providerConfig, 'AIRTIME', network).flatMap((provider) => {
                const code = PROVIDER_CODES[provider];
                return code ? [{ network, name: network, serviceID: code + '_' + id }] : [];
            }),
        );
        delete data.providerConfig;
        delete data.billamAirtimeNetworks;
    }
    return { response: marked, raw, providerConfig };
}

function selectedProvider(config: VtuProviderConfig, serviceType: VtuServiceType, provider: string, network?: string) {
    return selectVtuProviders(config, serviceType, network).includes(provider);
}

function findPlan(plans: unknown, provider: string, serviceID: string, network?: string, defaultProvider?: string) {
    if (!Array.isArray(plans)) return null;
    const normalizedNetwork = normalizeNetworkName(network);
    const matches = plans.filter((item) => {
        if (!item || typeof item !== 'object') return false;
        const plan = item as Record<string, any>;
        if (String(plan.provider || defaultProvider || '').toLowerCase() !== provider || String(plan.serviceID ?? '') !== serviceID) return false;
        return !normalizedNetwork || normalizeNetworkName(String(plan.network || plan.cable || plan.disco || '')) === normalizedNetwork;
    });
    return matches.length === 1 ? matches[0] as Record<string, any> : null;
}

/** Resolve a prefixed API ID only when that provider is currently selected for the same service/network. */
export function resolvePublicApiService(
    catalog: PublicApiCatalog,
    serviceType: VtuServiceType,
    publicServiceID: string,
    requestedNetwork?: string,
): PublicApiResolvedService | null {
    const decoded = decodePublicApiServiceID(publicServiceID);
    if (!decoded) return null;
    const { provider, providerCode, serviceID } = decoded;
    const data = catalog.raw?.data || {};
    const requested = normalizeNetworkName(requestedNetwork);
    if (decoded.network && requested && decoded.network !== requested) return null;

    if (serviceType === 'AIRTIME') {
        const mappedNetwork = NETWORK_BY_AIRTIME_ID[serviceID];
        const network = requested || mappedNetwork;
        if (!mappedNetwork || !network || mappedNetwork !== network) return null;
        if (!selectedProvider(catalog.providerConfig, serviceType, provider, network)) return null;
        return { provider, providerCode, serviceID, providerServiceID: serviceID, network };
    }

    if (serviceType === 'DATA') {
        const plan = findPlan(data.dataPlans, provider, serviceID, decoded.network || requested);
        if (!plan) return null;
        const network = normalizeNetworkName(String(plan.network || requested));
        if (!network || !selectedProvider(catalog.providerConfig, serviceType, provider, network)) return null;
        return {
            provider,
            providerCode,
            serviceID,
            providerServiceID: String(plan.providerServiceID || plan.serviceID),
            network,
            plan,
        };
    }

    if (serviceType === 'CABLE') {
        const plan = findPlan(data.cablePlans, provider, serviceID, requested);
        if (!plan) return null;
        const network = normalizeNetworkName(String(plan.cable || plan.network || requested));
        if (!selectedProvider(catalog.providerConfig, serviceType, provider, network || undefined)) return null;
        return {
            provider,
            providerCode,
            serviceID,
            providerServiceID: String(plan.providerServiceID || plan.serviceID),
            network: network || undefined,
            plan,
        };
    }

    if (serviceType === 'ELECTRICITY') {
        const plan = findPlan(data.electricity, provider, serviceID, requested);
        if (!plan) return null;
        const network = normalizeNetworkName(String(plan.disco || plan.network || plan.serviceID || requested));
        if (!selectedProvider(catalog.providerConfig, serviceType, provider, network || undefined)) return null;
        return {
            provider,
            providerCode,
            serviceID,
            providerServiceID: String(plan.providerServiceID || plan.serviceID),
            network: network || undefined,
            plan,
        };
    }

    if (serviceType === 'RECHARGE_PIN') {
        // The dashboard's existing Recharge PIN flow is Billam-only. Plans are
        // exposed only when Billam is enabled and its live catalogue is available.
        if (provider !== 'billam' || !catalog.providerConfig.enabledProviders.includes('billam')) return null;
        const plan = findPlan(data.rechargePinPlans, provider, serviceID, requested, 'billam');
        if (!plan) return null;
        const network = normalizeNetworkName(String(plan.network || requested));
        if (!network) return null;
        return { provider, providerCode, serviceID, providerServiceID: String(plan.providerServiceID || plan.serviceID), network, plan };
    }

    if (serviceType === 'EDUCATION') {
        const plan = findPlan(data.education, provider, serviceID, requested, 'inlomax');
        if (!selectedProvider(catalog.providerConfig, serviceType, provider, requested || undefined)) return null;
        if (Array.isArray(data.education) && !plan) return null;
        return {
            provider,
            providerCode,
            serviceID,
            providerServiceID: String(plan?.providerServiceID || plan?.serviceID || serviceID),
            plan: plan || undefined,
        };
    }

    return null;
}


export async function getPublicApiGeneralSettings() {
    const { data, error } = await supabaseAdmin
        .from('system_settings')
        .select('value')
        .eq('key', 'general')
        .maybeSingle();
    if (error) throw error;
    return data?.value && typeof data.value === 'object' ? data.value as Record<string, any> : {};
}

export async function getPublicApiWallet(userId: string) {
    const { data, error } = await supabaseAdmin
        .from('wallets')
        .select('balance, currency')
        .eq('user_id', userId)
        .maybeSingle();
    if (error) throw error;
    return { balance: Number(data?.balance || 0), currency: String(data?.currency || 'NGN') };
}

export async function reservePublicApiPurchase(input: {
    userId: string;
    requestId: string;
    amount: number;
    serviceType: string;
    provider: string;
    meta: Record<string, unknown>;
}) {
    const { data, error } = await supabaseAdmin.rpc('public_api_reserve_purchase', {
        p_user_id: input.userId,
        p_request_id: input.requestId,
        p_amount: input.amount,
        p_service_type: input.serviceType,
        p_provider: input.provider,
        p_meta: input.meta,
    });
    if (error) throw error;
    return data as Record<string, any>;
}

export async function finalizePublicApiPurchase(input: {
    userId: string;
    requestId: string;
    outcome: 'success' | 'failed' | 'processing';
    providerReference?: string | null;
    meta?: Record<string, unknown>;
}) {
    const { data, error } = await supabaseAdmin.rpc('public_api_finalize_purchase', {
        p_user_id: input.userId,
        p_request_id: input.requestId,
        p_outcome: input.outcome,
        p_provider_ref: input.providerReference || null,
        p_meta: input.meta || {},
    });
    if (error) throw error;
    return data as Record<string, any>;
}

export async function getPublicApiTransaction(userId: string, reference: string) {
    const select = 'id, user_id, type, amount, charged_amount, service_type, status, reference, provider_ref, provider, meta, created_at';
    const find = async (column: 'reference' | 'provider_ref' | 'meta->>api_request_id') => {
        const { data, error } = await supabaseAdmin
            .from('transactions')
            .select(select)
            .eq('user_id', userId)
            .eq('meta->>source', 'public_api')
            .eq(column, reference)
            .maybeSingle();
        if (error) throw error;
        return data;
    };
    const transaction = await find('reference') || await find('provider_ref') || await find('meta->>api_request_id');
    if (!transaction) return null;
    const meta = transaction.meta && typeof transaction.meta === 'object' ? transaction.meta as Record<string, any> : {};
    return {
        reference: transaction.reference,
        requestId: meta.api_request_id || null,
        status: String(transaction.status || '').toLowerCase() === 'processing' ? 'pending' : transaction.status,
        serviceType: transaction.service_type,
        amount: Number(transaction.amount || 0),
        chargedAmount: Number(transaction.charged_amount || 0),
        providerReference: transaction.provider_ref || null,
        provider: String(transaction.provider || '').toLowerCase(),
        lastStatusCheckAt: meta.last_status_check_at || null,
        createdAt: transaction.created_at,
        result: meta.result_data || null,
        message: meta.message || null,
    };
}
