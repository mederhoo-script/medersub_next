'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { Lock, Mail, Loader2, Eye, EyeOff } from 'lucide-react';
import dynamic from 'next/dynamic';

const TelegramButton = dynamic(() => import('@/components/auth/telegram-button'), { ssr: false });
const TelegramMiniAppLogin = dynamic(() => import('@/components/auth/telegram-miniapp-login'), { ssr: false });

type TelegramWindow = Window & {
    Telegram?: { WebApp?: { initData?: string } };
};

export default function LoginPage() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isTelegram, setIsTelegram] = useState(false);

    // Telegram's SDK is loaded asynchronously on this page only. It no longer
    // blocks parsing/hydration for every route in the application.
    useEffect(() => {
        const telegramWindow = window as TelegramWindow;
        if (telegramWindow.Telegram?.WebApp?.initData) {
            setIsTelegram(true);
            return;
        }

        const script = document.createElement('script');
        script.src = 'https://telegram.org/js/telegram-web-app.js';
        script.async = true;
        script.onload = () => {
            if ((window as TelegramWindow).Telegram?.WebApp?.initData) {
                setIsTelegram(true);
            }
        };
        document.head.appendChild(script);

        return () => {
            script.onload = null;
        };
    }, []);

    const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (loading) return;

        setLoading(true);
        setError(null);

        try {
            const { data, error: authError } = await supabase.auth.signInWithPassword({
                email: email.trim().toLowerCase(),
                password,
            });

            if (authError) {
                setError(authError.message.toLowerCase().includes('invalid login credentials')
                    ? 'Incorrect email or password. Please try again.'
                    : authError.message || 'Unable to sign in. Please try again.');
                return;
            }

            if (!data.session || !data.user) {
                setError('Sign-in did not create a session. Please try again.');
                return;
            }

            // A full navigation ensures the newly written Supabase cookies are
            // sent on the first protected request (including iOS Safari).
            window.location.assign('/dashboard');
        } catch (err) {
            console.error('[Auth] Login failed:', err);
            setError(err instanceof Error
                ? err.message
                : 'Unable to sign in right now. Check your connection and try again.');
        } finally {
            setLoading(false);
        }
    };

    if (isTelegram) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 gap-4">
                <TelegramMiniAppLogin />
            </div>
        );
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4 sm:px-6 lg:px-8">
            <div className="max-w-md w-full space-y-8 bg-white p-8 rounded-2xl shadow-sm border border-gray-100">
                <div className="text-center">
                    <h2 className="mt-6 text-3xl font-extrabold text-gray-900">Welcome Back</h2>
                    <p className="mt-2 text-sm text-gray-600">Sign in to your account</p>
                </div>
                <form className="mt-8 space-y-6" onSubmit={handleLogin}>
                    <div className="rounded-md shadow-sm -space-y-px">
                        <div className="relative mb-4">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                <Mail className="h-5 w-5 text-gray-400" />
                            </div>
                            <input
                                type="email"
                                autoComplete="email"
                                required
                                className="appearance-none rounded-lg relative block w-full pl-10 px-3 py-3 border border-gray-300 placeholder-gray-500 text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500 focus:z-10 sm:text-sm"
                                placeholder="Email address"
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                            />
                        </div>
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                <Lock className="h-5 w-5 text-gray-400" />
                            </div>
                            <input
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="current-password"
                                required
                                className="appearance-none rounded-lg relative block w-full pl-10 pr-10 py-3 border border-gray-300 placeholder-gray-500 text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500 focus:z-10 sm:text-sm"
                                placeholder="Password"
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute inset-y-0 right-0 pr-3 flex items-center"
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                            >
                                {showPassword ? <EyeOff className="h-5 w-5 text-gray-400 hover:text-gray-600" /> : <Eye className="h-5 w-5 text-gray-400 hover:text-gray-600" />}
                            </button>
                        </div>
                    </div>

                    {error && <div role="alert" aria-live="polite" className="text-red-600 text-sm text-center">{error}</div>}

                    <div className="flex items-center justify-end">
                        <div className="text-sm">
                            <Link href="/forgot-password" className="font-medium text-blue-600 hover:text-blue-500">
                                Forgot your password?
                            </Link>
                        </div>
                    </div>

                    <div>
                        <button
                            type="submit"
                            disabled={loading}
                            className="group relative w-full flex justify-center py-3 px-4 border border-transparent text-sm font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-70 disabled:cursor-not-allowed transition-colors"
                        >
                            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Sign in'}
                        </button>
                    </div>

                    <div><TelegramButton /></div>
                </form>
                <div className="text-center text-sm">
                    <p className="text-gray-600">
                        Don&apos;t have an account?{' '}
                        <Link href="/register" className="font-medium text-blue-600 hover:text-blue-500">Sign up</Link>
                    </p>
                </div>
            </div>
        </div>
    );
}
