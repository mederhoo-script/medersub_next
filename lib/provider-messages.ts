/** Keeps provider response messages visible while masking supplier wallet-funding details. */
export function customerFacingProviderMessage(value: unknown, fallback = 'Service temporarily unavailable. Please try again later.') {
    const message = String(value || '').trim();
    if (!message) return fallback;

    const normalized = message.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    // Providers use several word orders, e.g. "Insufficient funds",
    // "wallet balance is insufficient", and the misspelled "Insuffucient funds".
    // Mask supplier wallet-funding errors without hiding ordinary service errors.
    const isProviderFundingError =
        /\binsufficient balance\b/i.test(normalized) ||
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
    const safeRecord = safeResponse as Record<string, unknown>;
    const rawData = safeRecord.data;
    const safeData = rawData && typeof rawData === 'object' && !Array.isArray(rawData)
        ? { ...(rawData as Record<string, unknown>) }
        : rawData;
    if (safeData && typeof safeData === 'object' && !Array.isArray(safeData)) {
        const dataRecord = safeData as Record<string, unknown>;
        const providerError = dataRecord.error ?? dataRecord.message ?? dataRecord.detail;
        if (providerError && customerFacingProviderMessage(providerError, '') === 'Service temporarily unavailable. Please try again later.') {
            delete dataRecord.error;
            delete dataRecord.message;
            delete dataRecord.detail;
        }
    }
    return { ...safeResponse, ...(safeData !== undefined ? { data: safeData } : {}), message: providerResponseMessage(response) };
}
