/** Keeps provider response messages visible while masking supplier wallet-funding details. */
export function customerFacingProviderMessage(value: unknown, fallback = 'Service temporarily unavailable. Please try again later.') {
    const message = String(value || '').trim();
    if (!message) return fallback;

    const normalized = message.toLowerCase();
    // Providers use several word orders, e.g. "Insufficient funds",
    // "wallet balance is insufficient", and the misspelled "Insuffucient funds".
    // Mask supplier wallet-funding errors without hiding ordinary service errors.
    const isProviderFundingError =
        /\b(insufficient|insuffucient)\b.*\b(funds?|balance|wallet)\b/i.test(normalized) ||
        /\b(funds?|balance|wallet)\b.*\b(insufficient|insuffucient)\b/i.test(normalized);

    if (isProviderFundingError) {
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
