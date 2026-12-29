import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
// Force rebuild
import { supabaseAdmin } from '@/lib/supabase-admin';
import { calculateDataProfit, calculateProviderDataProfit, educationProfitPerPin, type PricingSettings } from '@/utils/pricing';
import { getRewardSpendEligibility } from '@/lib/rewards';
import { TRANSACTION_PIN_PATTERN, verifyTransactionPin } from '@/lib/transaction-pin';
import { generatedVtuReference, getBillamAirtimeRate, normalizeVtuProviderConfig, purchaseWithVtuProviders, selectVtuProviders, type VtuServiceType } from '@/lib/vtu-providers';
import { customerFacingProviderMessage, providerResponseMessage } from '@/lib/provider-messages';

type SystemSettingRow = { key: string; value: unknown };


async function getAuthenticatedUserId() {
    const cookieStore = await cookies();
    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                getAll() {
                    return cookieStore.getAll();
                },
                setAll(cookiesToSet) {
                    cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
                },
            },
        }
    );

    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) return null;
    return user.id;
}

function jsonError(message: string, status: number, extra: Record<string, unknown> = {}) {
    return NextResponse.json({ ok: false, error: message, ...extra }, { status });
}

function jsonSuccess(payload: Record<string, unknown>) {
    return NextResponse.json({ ok: true, ...payload });
}

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const { userId, serviceType, amount, mobileNumber, serviceID, network, planName, meterType, quantity, paymentSource, transactionPin, biometricToken } = body;
        const portedNumber = body.portedNumber !== false;
        const selectedPaymentSource = paymentSource === 'reward' ? 'reward' : 'wallet';
        const authenticatedUserId = await getAuthenticatedUserId();

        if (!authenticatedUserId) {
            return jsonError('Unauthorized', 401);
        }

        if (authenticatedUserId !== userId) {
            return jsonError('You can only make purchases from your own account.', 403);
        }

        console.log('Purchase Request:', { userId, serviceType, amount, mobileNumber, planName });

        // Validate required fields (mobileNumber not required for EDUCATION)
        if (!userId || amount === undefined || amount === null || !serviceID) {
            return jsonError('Missing required fields', 400);
        }

        const requestedAmount = Number(amount);
        if (!Number.isFinite(requestedAmount) || requestedAmount <= 0 || (serviceType !== 'RECHARGE_PIN' && !Number.isInteger(requestedAmount))) {
            return jsonError('Enter a valid whole-naira purchase amount.', 400);
        }

        if (serviceType !== 'EDUCATION' && serviceType !== 'RECHARGE_PIN' && !mobileNumber) {
            return jsonError('Mobile number is required', 400);
        }

        const hasBiometricToken = typeof biometricToken === 'string' && biometricToken.trim().length > 0;
        if (!hasBiometricToken && !TRANSACTION_PIN_PATTERN.test(transactionPin || '')) {
            return jsonError('Enter your 4-digit transaction PIN or approve with biometrics.', 400);
        }

        if (hasBiometricToken) {
            const { data: pinProfile, error: pinProfileError } = await supabaseAdmin
                .from('profiles')
                .select('transaction_pin_changed')
                .eq('id', userId)
                .single();
            if (pinProfileError || !pinProfile) {
                return jsonError('User profile not found.', 404);
            }
            if (!pinProfile.transaction_pin_changed) {
                return jsonError('Set a new transaction PIN before making purchases.', 403);
            }

            const { data: approval, error: approvalError } = await supabaseAdmin
                .from('transaction_biometric_approvals')
                .select('token, expires_at, consumed_at')
                .eq('token', biometricToken)
                .eq('user_id', userId)
                .maybeSingle();

            if (approvalError || !approval) {
                return jsonError('Invalid biometric approval.', 401);
            }

            if (approval.consumed_at || new Date(approval.expires_at) < new Date()) {
                return jsonError('Biometric approval has expired or already been used.', 401);
            }

            await supabaseAdmin
                .from('transaction_biometric_approvals')
                .update({ consumed_at: new Date().toISOString() })
                .eq('token', biometricToken);
        } else {
            const { data: pinProfile, error: pinProfileError } = await supabaseAdmin
                .from('profiles')
                .select('transaction_pin_hash, transaction_pin_changed')
                .eq('id', userId)
                .single();

            if (pinProfileError || !pinProfile) {
                return jsonError('User profile not found.', 404);
            }

            if (!pinProfile.transaction_pin_hash) {
                return jsonError('Set up your transaction PIN in Account Settings before making purchases.', 403);
            }

            if (!pinProfile.transaction_pin_changed) {
                return jsonError('Change your default transaction PIN in Account Settings before making purchases.', 403);
            }

            if (!verifyTransactionPin(transactionPin, pinProfile.transaction_pin_hash)) {
                return jsonError('Invalid transaction PIN.', 401);
            }
        }

        // 0. Check for Maintenance Mode & Markup
        const { data: settings } = await supabaseAdmin.from('system_settings').select('*');
        const config = (settings as SystemSettingRow[] | null)?.reduce<Record<string, unknown>>((acc, curr) => {
            acc[curr.key] = curr.value;
            return acc;
        }, {}) || {};

        const generalConfig = (config.general as (PricingSettings & { maintenance?: boolean }) | undefined) || {};

        if (generalConfig.maintenance) {
            return jsonError('System is currently under maintenance. Please try again later.', 503);
        }

        // ... existing serviceKey logic ...

        const { data: providerSetting } = await supabaseAdmin
            .from('system_settings')
            .select('value')
            .eq('key', 'vtu_provider_config')
            .maybeSingle();
        const providerConfig = normalizeVtuProviderConfig(providerSetting?.value);
        const configuredProviders = serviceType === 'RECHARGE_PIN' ? ['billam'] : selectVtuProviders(providerConfig, serviceType as VtuServiceType, network);
        const requestedPlanProvider = typeof body.provider === 'string' ? body.provider.toLowerCase() : '';
        const providers = requestedPlanProvider && configuredProviders.includes(requestedPlanProvider)
            ? [requestedPlanProvider, ...configuredProviders.filter((item) => item !== requestedPlanProvider)]
            : configuredProviders;
        const provider = providers[0] || 'inlomax';
        const apiProfit = serviceType === 'AIRTIME'
            ? Math.max(0, Number(providerConfig.providerAirtimeProfit?.[provider] ?? providerConfig.providerProfit?.[provider] ?? 0))
            : Math.max(0, Number(providerConfig.providerProfit?.[provider] || 0));

        let markupToApply = 0;
        let discount = 0;
        const billamAirtimeRate = serviceType === 'AIRTIME' && provider === 'billam'
            ? await getBillamAirtimeRate(network)
            : null;
        if (serviceType === 'AIRTIME' && provider === 'billam' && !billamAirtimeRate) {
            return jsonError('Billam airtime rates are unavailable right now. Please try again later.', 503);
        }

        if (serviceType === 'DATA' && planName) {
            markupToApply = calculateDataProfit(planName, generalConfig, network) + calculateProviderDataProfit(planName, provider, network, { provider_data_profit: providerConfig.providerDataProfit });
        } else if (serviceType === 'AIRTIME') {
            const purchaseAmount = Number(amount);
            if (provider === 'billam' && billamAirtimeRate) {
                // Billam's supplier discount is split between platform profit and customer discount.
                discount = purchaseAmount * (billamAirtimeRate.customerDiscountPercent / 100);
            } else {
                markupToApply = apiProfit;
                if (network === 'MTN' || network === 'AIRTEL') discount = purchaseAmount * 0.01;
                else discount = purchaseAmount * 0.02;
            }
        } else if (serviceType === 'CABLE') {
            // DB markup for CABLE could be added here if needed, or specific logic.
            // For now, assume markup/discount logic is similar to others or standard DB config
            const globalMarkup = Number(generalConfig.markup || 0);
            markupToApply = globalMarkup + apiProfit;
        } else if (serviceType === 'ELECTRICITY') {
            // Billam's electricity wallet settlement is provider-authoritative; don't undercharge it.
            markupToApply = apiProfit;
            const purchaseAmount = Number(amount);
            if (provider !== 'billam') discount = purchaseAmount * 0.005;
        } else if (serviceType === 'EDUCATION') {
            const qty = Number(quantity || 1);
            markupToApply = educationProfitPerPin(generalConfig) * qty + apiProfit * qty;
        } else if (serviceType === 'RECHARGE_PIN') {
            const qty = Number(quantity || 1);
            markupToApply = (Math.max(0, Number(generalConfig.markup || 0)) + apiProfit) * qty;
        } else {
            // Fallback to DB markup for other services
            const globalMarkup = Number(generalConfig.markup || 0);
            markupToApply = globalMarkup + apiProfit;
        }

        // Calculate total cost to user 
        // For Airtime: Charged = Amount - Discount
        // For Data/Others: Charged = Amount + Markup
        const totalCharge = (Number(amount) + markupToApply) - discount;

        // 1. Check User Balance based on selected payment source
        let currentBalance = 0;
        if (selectedPaymentSource === 'reward') {
            const { data: profile, error: profileError } = await supabaseAdmin
                .from('profiles')
                .select('reward_balance_ngn,telegram_id,reward_ads_watched,reward_referrals_count')
                .eq('id', userId)
                .single();

            if (profileError || !profile) {
                return jsonError('User profile not found.', 404);
            }

            const rewardSpendEligibility = getRewardSpendEligibility({
                telegramId: (profile.telegram_id as string) || null,
                rewardAdsWatched: Number(profile.reward_ads_watched || 0),
                rewardReferralsCount: Number(profile.reward_referrals_count || 0),
            });

            if (!rewardSpendEligibility.canSpendRewards) {
                const remainingRequirements = [
                    rewardSpendEligibility.remainingAdsToWatch > 0
                        ? `watch ${rewardSpendEligibility.remainingAdsToWatch} more ${rewardSpendEligibility.remainingAdsToWatch === 1 ? 'ad' : 'ads'}`
                        : '',
                    rewardSpendEligibility.remainingReferrals > 0
                        ? `refer ${rewardSpendEligibility.remainingReferrals} more ${rewardSpendEligibility.remainingReferrals === 1 ? 'user' : 'users'}`
                        : '',
                ].filter(Boolean);
                const requirementMessage = remainingRequirements.length > 0
                    ? `${remainingRequirements.join(' and ')} first.`
                    : 'Complete your Telegram reward stage requirements first.';
                return jsonError(`Telegram reward spend locked. ${requirementMessage}`, 400, { stage: rewardSpendEligibility });
            }

            if (profile.telegram_id) {
                const { data: fundingTransactions, error: fundingError } = await supabaseAdmin
                    .from('transactions')
                    .select('charged_amount')
                    .eq('user_id', userId)
                    .eq('type', 'deposit')
                    .eq('status', 'success');

                if (fundingError) {
                    console.error('Failed to load funding transactions for reward spend cap:', fundingError);
                    return jsonError('Unable to verify reward spend cap. Please try again.', 500);
                }

                const { data: rewardSpendTransactions, error: rewardSpendTxError } = await supabaseAdmin
                    .from('reward_transactions')
                    .select('amount_ngn')
                    .eq('user_id', userId)
                    .eq('type', 'spend_on_vtu')
                    .lt('amount_ngn', 0);

                if (rewardSpendTxError) {
                    console.error('Failed to load reward spend transactions for cap check:', rewardSpendTxError);
                    return jsonError('Unable to verify reward spend cap. Please try again.', 500);
                }

                const totalWalletFunding = (fundingTransactions || []).reduce((sum, tx) => sum + Number(tx.charged_amount || 0), 0);
                const totalRewardSpent = (rewardSpendTransactions || []).reduce((sum, tx) => sum + Math.abs(Number(tx.amount_ngn || 0)), 0);
                const unlockedRewardSpend = Math.floor(totalWalletFunding / 500) * 300;
                const projectedRewardSpend = totalRewardSpent + totalCharge;

                if (projectedRewardSpend > unlockedRewardSpend) {
                    const nextUnlockedTier = Math.ceil(projectedRewardSpend / 300);
                    const requiredFundingForProjectedSpend = nextUnlockedTier * 500;
                    const additionalFundingNeeded = Math.max(0, requiredFundingForProjectedSpend - totalWalletFunding);
                    return jsonError(`Reward spend limit reached. You've unlocked ₦${unlockedRewardSpend.toLocaleString()} reward spend from ₦${totalWalletFunding.toLocaleString()} wallet funding. Fund ₦${additionalFundingNeeded.toLocaleString()} more in main wallet to continue.`, 400);
                }
            }

            currentBalance = Number(profile.reward_balance_ngn || 0);
        } else {
            const { data: wallet, error: walletError } = await supabaseAdmin
                .from('wallets')
                .select('balance')
                .eq('user_id', userId)
                .single();

            if (walletError || !wallet) {
                return jsonError('User wallet not found.', 404);
            }
            currentBalance = Number(wallet.balance);
        }

        if (currentBalance < totalCharge) {
            return jsonError(`Insufficient ${selectedPaymentSource} balance. Required: ₦${totalCharge}`, 400);
        }

        console.log('[vtu] provider selection', {
            serviceType,
            network,
            configured: providerSetting?.value || null,
            selected: provider,
        });
        if (!provider) {
            return jsonError('Invalid service type', 400);
        }
        const providerRequestReference = provider === 'billam' ? (typeof body.requestId === 'string' && body.requestId.trim() ? body.requestId.trim().slice(0, 120) : generatedVtuReference(serviceType)) : provider === 'smeapi' ? generatedVtuReference(serviceType) : undefined;
        const apiResponse = await purchaseWithVtuProviders(providers, {
            requestId: providerRequestReference,
            serviceType: serviceType as VtuServiceType,
            network,
            serviceID,
            providerServiceID: body.providerServiceID,
            mobileNumber,
            amount: Number(amount),
            meterType: meterType || 1,
            quantity: Number(quantity || 1),
            portedNumber,
            businessName: typeof body.businessName === 'string' ? body.businessName.trim().slice(0, 80) : undefined,
            phone: typeof body.phone === 'string' ? body.phone.trim() : undefined,
        });

        const finalProvider = String(apiResponse.selectedProvider || provider);
        if (apiResponse.status !== 'success') {
            // Keep the provider's exact status for diagnostics, but store only
            // values accepted by the existing transactions.status constraint.
            const providerStatus = String(apiResponse.status || 'unknown').trim().toLowerCase() || 'unknown';
            const failedProviderStatuses = new Set(['fail', 'failed', 'failure', 'error', 'cancelled', 'canceled', 'expired', 'rejected']);
            const recordedStatus = failedProviderStatuses.has(providerStatus) ? 'failed' : 'pending';
            const providerPayload = apiResponse.data?.data && typeof apiResponse.data.data === 'object'
                ? apiResponse.data.data
                : apiResponse.data;
            const providerOrderUid = apiResponse.order_uid
                || providerPayload?.order_uid
                || apiResponse.data?.order_uid
                || null;
            const providerErrorCode = apiResponse.code
                || providerPayload?.error
                || apiResponse.data?.error
                || null;
            const providerRefunded = apiResponse.refunded === true
                || providerPayload?.refunded === true
                || apiResponse.data?.refunded === true;
            const providerReference = providerOrderUid
                || providerPayload?.reference
                || apiResponse.data?.reference
                || apiResponse.reference
                || providerPayload?.ref
                || apiResponse.data?.ref
                || apiResponse.ref
                || providerRequestReference
                || `REF-${Date.now()}`;
            const { error: historyError } = await supabaseAdmin.from('transactions').insert({
                user_id: userId,
                type: 'purchase',
                amount: Number(amount),
                charged_amount: totalCharge,
                service_type: serviceType,
                status: recordedStatus,
                reference: providerReference,
                provider,
                provider_ref: providerOrderUid || providerPayload?.reference || apiResponse.data?.reference || apiResponse.reference || providerRequestReference || null,
                meta: {
                    service_type: serviceType,
                    service_id: serviceID,
                    mobile: mobileNumber,
                    network,
                    provider: finalProvider,
                    provider_status: providerStatus,
                    order_uid: providerOrderUid,
                    provider_error_code: providerErrorCode,
                    provider_refunded: providerRefunded,
                    provider_message: providerResponseMessage(apiResponse, ''),
                    provider_response: apiResponse,
                    ...(serviceType === 'DATA' ? {
                        plan_name: planName || null,
                        data_type: body.dataType || null,
                        validity: body.validity || null,
                        ported_number: portedNumber,
                    } : {}),
                    payment_source: selectedPaymentSource,
                    balance_before: currentBalance,
                    balance_after: currentBalance,
                    balance_type: selectedPaymentSource,
                    markup_applied: markupToApply,
                    profit: markupToApply,
                },
            });

            if (historyError) {
                console.error('Failed to record non-success provider transaction:', historyError);
                return jsonError('Unable to save the transaction record. Please check your transaction history before retrying.', 500);
            }

            return NextResponse.json({
                ok: true,
                status: providerStatus,
                recorded: true,
                message: providerResponseMessage(apiResponse),
            });
        }

        // 3. Deduct Total Charge from selected balance
        let newBalance = currentBalance - totalCharge;
        let balanceUpdateError: { message?: string } | null = null;
        if (selectedPaymentSource === 'reward') {
            const { data: rewardSpendBalance, error: rewardSpendError } = await supabaseAdmin.rpc('spend_reward_on_vtu', {
                p_user_id: userId,
                p_amount: totalCharge,
                p_meta: {
                    service_type: serviceType,
                    service_id: serviceID,
                    provider,
                    inlomax_id: provider === 'inlomax' ? apiResponse.data?.id || null : null,
                    plan_name: planName || null,
                    provider_service_id: body.providerServiceID || null,
                    meter_type: meterType ?? null,
                    ...(quantity !== undefined && quantity !== null ? { quantity: Number(quantity) } : {}),
                    ...(body.dataType ? { data_type: body.dataType } : {}),
                    ...(serviceType === 'DATA' ? { ported_number: portedNumber } : {}),
                    provider_ref: apiResponse.data?.reference || null,
                    payment_source: 'reward',
                }
            });
            if (rewardSpendError) {
                balanceUpdateError = rewardSpendError;
            } else {
                // `spend_reward_on_vtu` returns a numeric scalar balance.
                const rpcBalance = rewardSpendBalance as number | null;
                if (typeof rpcBalance === 'number' && Number.isFinite(rpcBalance)) {
                    newBalance = rpcBalance;
                } else {
                    throw new Error(`Reward spend RPC returned invalid balance. Expected numeric value but got: ${String(rewardSpendBalance)}. Check reward RPC deployment and response format.`);
                }
            }
        } else {
            const walletUpdate = await supabaseAdmin
                .from('wallets')
                .update({ balance: newBalance })
                .eq('user_id', userId);
            balanceUpdateError = walletUpdate.error;
        }

        if (balanceUpdateError) {
            console.error('CRITICAL: Provider confirmed purchase but wallet deduction failed', userId, totalCharge, balanceUpdateError);
        }

        // Record the provider result before returning anything to the client.
        // A provider success is not a completed platform transaction until the
        // user's selected balance has also been debited successfully.
        const transactionStatus = balanceUpdateError ? 'pending' : 'success';
        const transactionInsert = await supabaseAdmin.from('transactions').insert({
            user_id: userId,
            type: 'purchase',
            amount: Number(amount),
            charged_amount: totalCharge,
            service_type: serviceType,
            status: transactionStatus,
            reference: apiResponse.data?.order_uid || apiResponse.data?.reference || apiResponse.reference || providerRequestReference || `REF-${Date.now()}`,
            provider,
            provider_ref: apiResponse.data?.reference || apiResponse.reference || providerRequestReference || null,
            meta: {
                service_type: serviceType,
                mobile: mobileNumber,
                network,
                provider,
                provider_status: String(apiResponse.status || 'success').toLowerCase(),
                order_uid: apiResponse.data?.order_uid || null,
                provider_message: providerResponseMessage(apiResponse, ''),
                provider_response: apiResponse.data || null,
                customer_name: apiResponse.data?.customer_name || apiResponse.data?.customerName || null,
                customer_address: apiResponse.data?.customer_address || apiResponse.data?.customerAddress || null,
                package_name: apiResponse.data?.package_name || apiResponse.data?.packageName || null,
                electricity_token: apiResponse.data?.token || null,
                electricity_units: apiResponse.data?.units || null,
                ...(serviceType === 'DATA' ? {
                    plan_name: planName || null,
                    data_type: body.dataType || null,
                    validity: body.validity || null,
                } : {}),
                payment_source: selectedPaymentSource,
                balance_before: currentBalance,
                balance_after: balanceUpdateError ? currentBalance : newBalance,
                balance_type: selectedPaymentSource,
                settlement_error: balanceUpdateError?.message || null,
                inlomax_id: apiResponse.data?.id || null,
                provider_ref: apiResponse.data?.order_uid || apiResponse.data?.reference || apiResponse.reference || providerRequestReference || null,
                markup_applied: markupToApply,
                profit: markupToApply,
                ...(serviceType === 'EDUCATION' && apiResponse.data?.pins ? { pins: apiResponse.data.pins } : {}),
                ...(serviceType === 'RECHARGE_PIN' && apiResponse.data?.pins ? { pins: apiResponse.data.pins } : {})
            }
        });

        if (transactionInsert.error) {
            console.error('CRITICAL: Provider purchase completed but transaction history insert failed', {
                userId, totalCharge, provider, providerReference: apiResponse.data?.reference || apiResponse.reference,
                error: transactionInsert.error,
            });
            // Never tell the client this is a completed purchase when its
            // durable transaction record could not be written.
            return jsonSuccess({
                success: false,
                status: 'pending',
                recorded: false,
                message: 'The provider returned a successful response, but MederSub could not save the receipt. Do not retry this purchase. Contact support and quote the provider reference.',
                providerReference: apiResponse.data?.reference || apiResponse.reference || providerRequestReference || null,
            });
        }

        if (balanceUpdateError) {
            return jsonSuccess({
                success: false,
                status: 'pending',
                recorded: true,
                newBalance: currentBalance,
                message: 'The provider returned a successful response, but your wallet debit needs review. This purchase is recorded for reconciliation. Do not submit it again.',
                providerReference: apiResponse.data?.reference || apiResponse.reference || providerRequestReference || null,
            });
        }

        return jsonSuccess({
            success: true,
            status: 'success',
            recorded: true,
            newBalance,
            message: apiResponse.message,
            ...(serviceType === 'EDUCATION' && apiResponse.data?.pins ? { pins: apiResponse.data.pins } : {})
        });

    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Internal Server Error';
        console.error('Purchase API Exception:', err);
        return jsonError(message, 500);
    }
}
