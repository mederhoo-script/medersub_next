'use client';

import { useEffect, useState } from 'react';
import { WifiOff, RefreshCw, ArrowLeft } from 'lucide-react';

export default function OfflinePage() {
  const [isOnline, setIsOnline] = useState(false);

  useEffect(() => {
    const update = () => setIsOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  return (
    <main className="min-h-[100dvh] bg-slate-50 px-5 py-10 text-slate-900 flex items-center justify-center">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-sm">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-pink-50 text-pink-600">
          <WifiOff size={30} aria-hidden="true" />
        </div>
        <p className="text-xs font-bold tracking-[0.2em] text-pink-600">MEDERSUB</p>
        <h1 className="mt-3 text-2xl font-bold tracking-tight">You’re offline</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          This page isn’t available without an internet connection. Your account,
          wallet and transactions remain safe. Reconnect and try again to continue.
        </p>
        <div className="mt-6 rounded-xl bg-slate-50 px-4 py-3 text-left text-xs leading-5 text-slate-600">
          {isOnline
            ? 'Your connection is back. You can retry this page now.'
            : 'Check your mobile data or Wi-Fi connection.'}
        </div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-pink-600 px-4 py-3 font-semibold text-white transition hover:bg-pink-700 active:scale-[0.98]"
        >
          <RefreshCw size={17} aria-hidden="true" />
          Try again
        </button>
        <a
          href="/"
          className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-pink-600"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          Back to home
        </a>
      </section>
    </main>
  );
}
