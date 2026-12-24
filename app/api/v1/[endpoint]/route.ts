import { NextResponse } from 'next/server';
import { publicInlomax } from '@/lib/inlomax';
import { getBillamOrder, getBillamRechargePinOrder, getConfiguredServices, purchaseWithVtuProvider, resolvePublicProvider, validateBillamCable, validateBillamMeter, type VtuServiceType } from '@/lib/vtu-providers';
import {
    ApiPayload,
    applyServiceMarkup,
    authenticatePublicApi,
    generatedRequestId,
    providerStatus,
    publicApiPricing,
    requirePositiveNumber,
    requireString,
} from '@/lib/public-api';
import { customerFacingProviderResponse } from '@/lib/provider-messages';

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

/** Service discovery and its selling prices are intentionally free to access. */
export async function OPTIONS(_request: Request, context: { params: Promise<{ endpoint: string }> }) {
    const { endpoint } = await context.params;
    return endpoint === 'services'
        ? new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' } })
        : new Response(null, { status: 404 });
}

async function bodyFor(request: Request): Promise<ApiPayload | null> {
    try {
        const body: unknown = await request.json();
        return body && typeof body === 'object' && !Array.isArray(body) ? body as ApiPayload : null;
    } catch {
        return null;
    }
}

export async function GET(request: Request, context: { params: Promise<{ endpoint: string }> }) {
    const { endpoint } = await context.params;
    if (!endpoints.has(endpoint) || !['services', 'balance'].includes(endpoint)) return failed('Endpoint not found', 404);
    // Service discovery is deliberately public so developers can browse plans before signing up.
    if (endpoint !== 'services' && !await authenticatePublicApi(request)) return failed('Invalid or missing API key', 401);

    const response = endpoint === 'services' ? await getConfiguredServices() : await publicInlomax.getBalance();
    const result = endpoint === 'services' ? applyServiceMarkup(response, await publicApiPricing()) : customerFacingProviderResponse(response as { status?: unknown; message?: unknown });
    return endpoint === 'services'
        ? publicServiceResponse(result, providerStatus(result))
        : NextResponse.json(result, { status: providerStatus(result) });
}

export async function POST(request: Request, context: { params: Promise<{ endpoint: string }> }) {
    const { endpoint } = await context.params;
    if (!endpoints.has(endpoint) || ['services', 'balance'].includes(endpoint)) return failed('Endpoint not found', 404);
    if (!await authenticatePublicApi(request)) return failed('Invalid or missing API key', 401);

    const body = await bodyFor(request);
    if (!body) return failed('Request body must be a JSON object', 400);
    const serviceID = requireString(body, 'serviceID');
    const network = requireString(body, 'network') || undefined;
    const portedNumber = body.ported_number !== false;
    // Preserve a supplied Inlomax-compatible request-id byte-for-byte; it is the
    // upstream idempotency reference used when a customer retries a purchase.
    const suppliedRequestId = body['request-id'];
    const requestId = typeof suppliedRequestId === 'string' && suppliedRequestId.length > 0
        ? suppliedRequestId
        : (purchases.has(endpoint) ? generatedRequestId() : undefined);
    const purchaseRequestId = requestId || generatedRequestId();
    let response: unknown;

    switch (endpoint) {
        case 'airtime': {
            const mobileNumber = requireString(body, 'mobileNumber');
            const amount = requirePositiveNumber(body, 'amount');
            if (!serviceID || !mobileNumber || !amount) return failed('serviceID, amount, and mobileNumber are required', 400);
            const route = await resolvePublicProvider('AIRTIME', serviceID, network);
            if (!route) return failed('Provider route is ambiguous. Include a valid network or refresh the service catalog.', 400);
            response = await purchaseWithVtuProvider(route.provider, { serviceType: 'AIRTIME', network: route.network, serviceID, mobileNumber, amount, requestId: purchaseRequestId, portedNumber });
            break;
        }
        case 'data': {
            const mobileNumber = requireString(body, 'mobileNumber');
            if (!serviceID || !mobileNumber) return failed('serviceID and mobileNumber are required', 400);
            const route = await resolvePublicProvider('DATA', serviceID, network);
            if (!route) return failed('Service ID was not found in the current catalog. Call GET /api/v1/services and use a current serviceID.', 400);
            response = await purchaseWithVtuProvider(route.provider, { serviceType: 'DATA', network: route.network, serviceID, providerServiceID: route.providerServiceID, mobileNumber, requestId: purchaseRequestId, portedNumber });
            break;
        }
        case 'validatecable': {
            const iucNum = requireString(body, 'iucNum');
            if (!serviceID || !iucNum) return failed('serviceID and iucNum are required', 400);
            const route = await resolvePublicProvider('CABLE', serviceID, network);
            if (route?.provider === 'billam' && !network) return failed('network is required for Billam TV validation. Use the provider code from GET /api/v1/services.', 400);
            response = route?.provider === 'billam' ? await validateBillamCable(route.network || network || '', iucNum) : await publicInlomax.validateCable(iucNum, serviceID);
            break;
        }
        case 'subcable': {
            const iucNum = requireString(body, 'iucNum');
            if (!serviceID || !iucNum) return failed('serviceID and iucNum are required', 400);
            const route = await resolvePublicProvider('CABLE', serviceID, network);
            if (!route) return failed('Provider route is unavailable. Include a valid network and refresh the service catalog.', 400);
            if (route.provider === 'billam' && !network) return failed('network is required for Billam TV purchases. Use the provider code from GET /api/v1/services.', 400);
            response = await purchaseWithVtuProvider(route.provider, { serviceType: 'CABLE', network: route.network || network, serviceID, mobileNumber: iucNum, requestId: purchaseRequestId });
            break;
        }
        case 'validatemeter': {
            const meterNum = requireString(body, 'meterNum');
            const meterType = requirePositiveNumber(body, 'meterType');
            if (!serviceID || !meterNum || !meterType) return failed('serviceID, meterNum, and meterType are required', 400);
            const route = await resolvePublicProvider('ELECTRICITY', serviceID, network);
            response = route?.provider === 'billam' ? await validateBillamMeter(route.network || network || serviceID, meterNum, meterType) : await publicInlomax.validateMeter(meterNum, serviceID, meterType);
            break;
        }
        case 'payelectric': {
            const meterNum = requireString(body, 'meterNum');
            const meterType = requirePositiveNumber(body, 'meterType');
            const amount = requirePositiveNumber(body, 'amount');
            if (!serviceID || !meterNum || !meterType || !amount) return failed('serviceID, meterNum, meterType, and amount are required', 400);
            const route = await resolvePublicProvider('ELECTRICITY', serviceID, network);
            if (!route) return failed('Provider route is unavailable. Include a valid disco code and refresh the service catalog.', 400);
            response = await purchaseWithVtuProvider(route.provider, { serviceType: 'ELECTRICITY', network: route.network || network, serviceID, mobileNumber: meterNum, meterType, amount, requestId: purchaseRequestId });
            break;
        }
        case 'education': {
            const quantity = requirePositiveNumber(body, 'quantity');
            if (!serviceID || !quantity || !Number.isInteger(quantity)) return failed('serviceID and a whole-number quantity are required', 400);
            response = await publicInlomax.purchaseEducation(serviceID, quantity, purchaseRequestId);
            break;
        }
        case 'rechargepin': {
            const quantity = requirePositiveNumber(body, 'quantity');
            const pinNetwork = String(network || '').toUpperCase();
            const denomination = String(serviceID || '');
            if (!['MTN', 'AIRTEL', 'GLO', '9MOBILE'].includes(pinNetwork) || !['100', '200', '500', '1000'].includes(denomination) || !quantity || !Number.isInteger(quantity) || quantity > 60) return failed('network, a supported denomination serviceID, and quantity from 1 to 60 are required', 400);
            response = await purchaseWithVtuProvider('billam', { serviceType: 'RECHARGE_PIN', network: pinNetwork, serviceID: denomination, mobileNumber: '', quantity, requestId: purchaseRequestId, businessName: requireString(body, 'businessName') || undefined });
            break;
        }
        case 'transaction': {
            const reference = requireString(body, 'reference');
            if (!reference) return failed('reference is required', 400);
            response = reference.startsWith('RPR_') ? await getBillamRechargePinOrder(reference) : /^RS[A-Z]_/.test(reference) ? await getBillamOrder(reference) : await publicInlomax.getTransaction(reference);
            break;
        }
        default:
            return failed('Endpoint not found', 404);
    }

    return NextResponse.json(customerFacingProviderResponse(response as { status?: unknown; message?: unknown }), { status: providerStatus(response) });
}
