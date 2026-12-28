import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { calculateDataProfit, educationProfitPerPin, type PricingSettings } from '@/utils/pricing';

export type ApiPayload = Record<string, unknown>;

export function hashApiKey(apiKey: string) {
    return createHash('sha256').update(apiKey).digest('hex');
}

export function createApiKey() {
    return `ms_live_${randomBytes(24).toString('base64url')}`;
}

export function apiKeyPrefix(apiKey: string) {
    return `${apiKey.slice(0, 16)}…${apiKey.slice(-4)}`;
}

function apiKeyEncryptionKey() {
    const secret = process.env.API_KEY_ENCRYPTION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!secret) throw new Error('API key encryption secret is not configured');
    return createHash('sha256').update(secret).digest();
}

export function encryptApiKey(apiKey: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', apiKeyEncryptionKey(), iv);
    const encrypted = Buffer.concat([cipher.update(apiKey, 'utf8'), cipher.final()]);
    return [iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), encrypted.toString('base64url')].join('.');
}

export function decryptApiKey(value: string) {
    const [ivValue, tagValue, encryptedValue] = value.split('.');
    if (!ivValue || !tagValue || !encryptedValue) throw new Error('Invalid encrypted API key');
    const decipher = createDecipheriv('aes-256-gcm', apiKeyEncryptionKey(), Buffer.from(ivValue, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagValue, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(encryptedValue, 'base64url')), decipher.final()]).toString('utf8');
}

export async function authenticatePublicApi(request: Request) {
    const authorization = request.headers.get('authorization');
    // Support the documented Token scheme as well as the conventional Bearer
    // and x-api-key forms used by API clients. This avoids rejecting valid
    // user keys simply because a client library chooses a different header.
    const match = authorization?.match(/^(?:Token|Bearer)\s+(.+)$/i);
    const apiKey = (match?.[1] || request.headers.get('x-api-key') || request.headers.get('api-key'))?.trim();
    if (!apiKey || !apiKey.startsWith('ms_live_')) return null;

    const { data, error } = await supabaseAdmin
        .from('profiles')
        .select('id, is_blocked')
        .eq('api_key_hash', hashApiKey(apiKey))
        .maybeSingle();

    if (error || !data || data.is_blocked) return null;
    return data.id as string;
}

export function providerStatus(response: unknown) {
    const status = typeof response === 'object' && response !== null && 'status' in response
        ? (response as { status?: unknown }).status
        : undefined;
    return status === 'success' ? 200 : 400;
}

export function generatedRequestId() {
    return `ms_${randomBytes(16).toString('hex')}`;
}

export function requireString(body: ApiPayload, name: string) {
    const value = body[name];
    return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function requirePositiveNumber(body: ApiPayload, name: string) {
    const value = Number(body[name]);
    return Number.isFinite(value) && value > 0 ? value : null;
}

type GeneralSettings = PricingSettings & {
    public_api_education_profit_per_pin?: number | string;
    public_api_recharge_pin_markup?: number | string;
    public_api_data_profit_by_network?: PricingSettings['data_profit_by_network'];
};

/** Returns the independent, fixed-profit configuration for public API plans. */
export async function publicApiPricing(): Promise<PricingSettings> {
    const { data } = await supabaseAdmin.from('system_settings').select('value').eq('key', 'general').maybeSingle();
    const settings = (data?.value || {}) as GeneralSettings;
    const raw = settings as Record<string, unknown>;
    const buckets = [
        'under_1gb', 'exactly_1gb', 'between_1_2gb', 'exactly_2gb', 'between_2_3gb',
        'exactly_3gb', 'between_3_4gb', 'exactly_4gb', 'between_4_5gb', 'exactly_5gb',
        'between_5_6gb', 'exactly_6gb', 'between_6_7gb', 'exactly_7gb', 'between_7_8gb',
        'exactly_8gb', 'between_8_9gb', 'exactly_9gb', 'between_9_10gb', 'exactly_10gb', 'over_10gb',
    ];
    const legacyBucket = (bucket: string) => {
        if (bucket === 'under_1gb') return 'up_to_1gb';
        if (bucket === 'over_10gb') return 'over_10gb';
        const match = bucket.match(/(?:between_\d+_|exactly_)(\d+)/);
        const upper = Number(match?.[1] || 1);
        return upper <= 3 ? 'up_to_3gb' : upper <= 5 ? 'up_to_5gb' : 'up_to_10gb';
    };
    const fallback = (bucket: string) => {
        const legacy = legacyBucket(bucket);
        return legacy === 'up_to_1gb' ? 10 : legacy === 'up_to_3gb' ? 20 : legacy === 'up_to_5gb' ? 30 : legacy === 'up_to_10gb' ? 50 : 100;
    };
    const pricing: Record<string, unknown> = {
        education_profit_per_pin: settings.public_api_education_profit_per_pin ?? 20,
        recharge_pin_profit_per_pin: Math.max(0, Number(settings.public_api_recharge_pin_markup) || 0),
        data_profit_by_network: settings.public_api_data_profit_by_network ?? {},
    };
    for (const bucket of buckets) {
        pricing[`data_profit_${bucket}`] = raw[`public_api_data_profit_${bucket}`] ?? raw[`public_api_data_profit_${legacyBucket(bucket)}`] ?? fallback(bucket);
    }
    return pricing as PricingSettings;
}

function markedAmount(value: unknown, profit: number) {
    const amount = Number(String(value).replace(/,/g, ''));
    if (!Number.isFinite(amount)) return value;
    return Number((amount + profit).toFixed(2));
}

/** Apply the admin's plan-tier and education profits to the public service catalogue. */
export function applyServiceMarkup(response: unknown, pricing: PricingSettings) {
    if (!response || typeof response !== 'object') return response;
    const clone = structuredClone(response) as { data?: Record<string, unknown> };
    const data = clone.data;
    if (!data || typeof data !== 'object') return clone;

    if (Array.isArray(data.dataPlans)) {
        data.dataPlans = data.dataPlans.map((plan) => {
            if (!plan || typeof plan !== 'object') return plan;
            const item = plan as ApiPayload;
            return 'amount' in item
                ? { ...item, amount: markedAmount(item.amount, calculateDataProfit(String(item.dataPlan || ''), pricing, String(item.network || item.network_name || ''))) }
                : item;
        });
    }

    if (Array.isArray(data.education)) {
        data.education = data.education.map((plan) => {
            if (!plan || typeof plan !== 'object') return plan;
            const item = plan as ApiPayload;
            return 'amount' in item
                ? { ...item, amount: markedAmount(item.amount, educationProfitPerPin(pricing)) }
                : item;
        });
    }

    if (Array.isArray(data.rechargePinPlans)) {
        const profitPerPin = Math.max(0, Number((pricing as PricingSettings & { recharge_pin_profit_per_pin?: number }).recharge_pin_profit_per_pin) || 0);
        data.rechargePinPlans = data.rechargePinPlans.map((plan) => {
            if (!plan || typeof plan !== 'object') return plan;
            const item = plan as ApiPayload;
            return 'amount' in item ? { ...item, amount: markedAmount(item.amount, profitPerPin) } : item;
        });
    }

    return clone;
}
