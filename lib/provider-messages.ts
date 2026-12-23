/** Keeps provider response messages visible while masking supplier wallet-funding details. */
export function customerFacingProviderMessage(value: unknown, fallback = 'Service temporarily unavailable. Please try again later.') {
    const message = String(value || '').trim();
    if (!message) return fallback;

    const normalized = message.toLowerCase();
    if (normalized.includes('insufficient funds') || normalized.includes('insuffucient funds')) {
        return 'Service temporarily unavailable. Please try again later.';
    }

    return message;
}

export function providerResponseMessage(response: { message?: unknown; msg?: unknown; api_response?: unknown }, fallback?: string) {
    return customerFacingProviderMessage(response.message || response.msg || response.api_response, fallback);
}

export function customerFacingProviderResponse<T extends { status?: unknown; message?: unknown; msg?: unknown; api_response?: unknown }>(response: T): Omit<T, 'msg' | 'api_response'> & { message: string } {
    if (!response || typeof response !== 'object') return response;
    const { msg: _msg, api_response: _apiResponse, ...safeResponse } = response;
    return { ...safeResponse, message: providerResponseMessage(response) };
}
