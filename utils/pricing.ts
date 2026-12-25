export type PricingSettings = {
    markup?: number | string;
    education_profit_per_pin?: number | string;
    data_profit_by_network?: Record<string, Record<string, number | string>>;
    provider_data_profit?: Record<string, Record<string, Record<string, number | string>>>;
    providerDataProfit?: Record<string, Record<string, Record<string, number | string>>>;
    [key: string]: unknown;
};

type DataProfitBucket = 'under_1gb' | 'exactly_1gb' | `between_${number}_${number}gb` | `exactly_${number}gb` | 'over_10gb';

const DATA_PROFIT_BUCKETS: Array<{ key: DataProfitBucket; fallback: number }> = [
    { key: 'under_1gb', fallback: 10 },
    { key: 'exactly_1gb', fallback: 20 },
    { key: 'between_1_2gb', fallback: 20 },
    { key: 'exactly_2gb', fallback: 20 },
    { key: 'between_2_3gb', fallback: 20 },
    { key: 'exactly_3gb', fallback: 20 },
    { key: 'between_3_4gb', fallback: 30 },
    { key: 'exactly_4gb', fallback: 30 },
    { key: 'between_4_5gb', fallback: 30 },
    { key: 'exactly_5gb', fallback: 30 },
    { key: 'between_5_6gb', fallback: 50 },
    { key: 'exactly_6gb', fallback: 50 },
    { key: 'between_6_7gb', fallback: 50 },
    { key: 'exactly_7gb', fallback: 50 },
    { key: 'between_7_8gb', fallback: 50 },
    { key: 'exactly_8gb', fallback: 50 },
    { key: 'between_8_9gb', fallback: 50 },
    { key: 'exactly_9gb', fallback: 50 },
    { key: 'between_9_10gb', fallback: 50 },
    { key: 'exactly_10gb', fallback: 50 },
    { key: 'over_10gb', fallback: 100 },
];

function normalizeNetworkKey(value?: string): string {
    const cleaned = String(value ?? '').trim().replace(/[_\-\s]+/g, '').toUpperCase();
    if (!cleaned) return '';
    if (cleaned.includes('T2MOBILE') || cleaned.includes('9MOBILE') || cleaned.includes('9MO') || cleaned.includes('T2M')) return 'T2MOBILE';
    return cleaned;
}

function legacyBucketFor(sizeInGB: number): 'up_to_1gb' | 'up_to_3gb' | 'up_to_5gb' | 'up_to_10gb' | 'over_10gb' {
    if (sizeInGB < 1) return 'up_to_1gb';
    if (sizeInGB <= 3) return 'up_to_3gb';
    if (sizeInGB <= 5) return 'up_to_5gb';
    if (sizeInGB <= 10) return 'up_to_10gb';
    return 'over_10gb';
}

function getNetworkOverride(settings: PricingSettings, network?: string, bucket?: DataProfitBucket, sizeInGB?: number) {
    if (!bucket) return undefined;
    const normalized = normalizeNetworkKey(network);
    if (!normalized || !settings.data_profit_by_network) return undefined;
    const networkSettings = settings.data_profit_by_network[normalized] || settings.data_profit_by_network[normalized.toLowerCase()];
    if (!networkSettings) return undefined;
    return networkSettings[bucket] ?? (sizeInGB === undefined ? undefined : networkSettings[legacyBucketFor(sizeInGB)]);
}

function getBucketKey(sizeInGB: number): DataProfitBucket {
    const exact = (target: number) => Math.abs(sizeInGB - target) < 0.000001;
    if (sizeInGB < 1) return 'under_1gb';
    if (exact(1)) return 'exactly_1gb';
    if (sizeInGB < 10) {
        const lower = Math.floor(sizeInGB);
        if (exact(lower)) return `exactly_${lower}gb` as DataProfitBucket;
        return `between_${lower}_${lower + 1}gb` as DataProfitBucket;
    }
    if (exact(10)) return 'exactly_10gb';
    return 'over_10gb';
}

type ProviderDataProfitBucket = 'under_1gb' | 'exactly_1gb' | 'between_1_2gb' | 'exactly_2gb' | 'between_2_3gb' | 'three_gb_plus';

function getProviderDataProfitBucket(sizeInGB: number): ProviderDataProfitBucket {
    const isExact = (target: number) => Math.abs(sizeInGB - target) < 0.001;
    if (sizeInGB < 1 && !isExact(1)) return 'under_1gb';
    if (isExact(1)) return 'exactly_1gb';
    if (sizeInGB < 2 && !isExact(2)) return 'between_1_2gb';
    if (isExact(2)) return 'exactly_2gb';
    if (sizeInGB < 3) return 'between_2_3gb';
    return 'three_gb_plus';
}

function nonNegativeNumber(value: unknown, fallback: number) {
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : fallback;
}

/** Calculates the configured profit for a data plan, retaining the original defaults. */
export function calculateDataProfit(planName: string, settings: PricingSettings = {}, network?: string): number {
    const name = planName.toLowerCase().replace(/\s/g, '');
    const match = name.match(/(\d+(?:\.\d+)?)(mb|gb|tb)/);

    if (!match) return nonNegativeNumber(settings.markup, 0);

    const value = parseFloat(match[1]);
    const unit = match[2];
    let sizeInGB = value;
    if (unit === 'mb') sizeInGB = value / 1024;
    else if (unit === 'tb') sizeInGB = value * 1024;

    const bucket = getBucketKey(sizeInGB);
    const fallbackValue = (DATA_PROFIT_BUCKETS.find((entry) => entry.key === bucket) || DATA_PROFIT_BUCKETS[0]).fallback;
    const networkOverride = getNetworkOverride(settings, network, bucket, sizeInGB);
    if (networkOverride !== undefined) return nonNegativeNumber(networkOverride, fallbackValue);

    const values = settings as Record<string, unknown>;
    const configured = values[`data_profit_${bucket}`];
    const legacy = values[`data_profit_${legacyBucketFor(sizeInGB)}`];
    return nonNegativeNumber(configured ?? legacy, fallbackValue);
}

export function educationProfitPerPin(settings: PricingSettings = {}) {
    return nonNegativeNumber(settings.education_profit_per_pin, 20);
}


/** API-specific data margin for a network and plan-size tier. */
export function calculateProviderDataProfit(planName: string, provider: string | undefined, network: string | undefined, settings: PricingSettings = {}): number {
    if (!provider || !network) return 0;
    const name = planName.toLowerCase().replace(/\s/g, '');
    const match = name.match(/(\d+(?:\.\d+)?)(mb|gb|tb)/);
    if (!match) return 0;
    const value = Number(match[1]);
    const unit = match[2];
    const sizeInGB = unit === 'mb' ? value / 1024 : unit === 'tb' ? value * 1024 : value;
    const bucket = getProviderDataProfitBucket(sizeInGB);
    const normalizedNetwork = normalizeNetworkKey(network);
    const configured = settings.provider_data_profit || settings.providerDataProfit || {};
    const providerEntry = Object.entries(configured).find(([key]) => key.trim().toLowerCase() === provider.trim().toLowerCase());
    const providerSettings = providerEntry?.[1];
    const networkEntry = Object.entries(providerSettings || {}).find(([key]) => normalizeNetworkKey(key) === normalizedNetwork);
    const networkSettings = networkEntry?.[1] as Record<string, number | string> | undefined;
    if (!networkSettings) return 0;
    if (networkSettings[bucket] !== undefined) return nonNegativeNumber(networkSettings[bucket], 0);

    // Backward compatibility for existing saved provider margins.
    const legacyBucket = bucket === 'under_1gb' ? 'up_to_1gb'
        : bucket === 'exactly_1gb' || bucket === 'between_1_2gb' || bucket === 'exactly_2gb' || bucket === 'between_2_3gb' ? 'up_to_3gb'
        : sizeInGB <= 5 ? 'up_to_5gb'
        : sizeInGB <= 10 ? 'up_to_10gb'
        : 'over_10gb';
    return nonNegativeNumber(networkSettings[legacyBucket], 0);
}
