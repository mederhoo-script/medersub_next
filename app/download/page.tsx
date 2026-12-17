import Link from 'next/link';
import { Download, ShieldCheck, Smartphone, ArrowLeft } from 'lucide-react';

const apkUrl = 'https://github.com/mederhoo-script/medersub_next/releases/latest/download/medersub.apk';

export default function DownloadPage() {
  return (
    <main className="min-h-screen bg-white px-5 py-10 text-slate-900">
      <div className="mx-auto flex min-h-[80vh] max-w-lg flex-col items-center justify-center text-center">
        <img src="/assets/medersub-icon.svg" alt="MederSub" className="mb-7 h-28 w-28" />
        <p className="text-sm font-semibold uppercase tracking-[0.22em] text-pink-600">Secure Instant Top-up Platform</p>
        <h1 className="mt-3 text-3xl font-black tracking-tight">Get the MEDERSUB app</h1>
        <p className="mt-3 max-w-sm text-sm leading-6 text-slate-500">Install the Android app for quick access to airtime, data, bills and your wallet.</p>
        <a href={apkUrl} className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-6 py-4 font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700"><Download className="h-5 w-5" /> Download Android APK</a>
        <div className="mt-5 flex items-center gap-2 text-xs text-slate-500"><ShieldCheck className="h-4 w-4 text-emerald-600" /> Signed MEDERSUB release</div>
        <div className="mt-2 flex items-center gap-2 text-xs text-slate-500"><Smartphone className="h-4 w-4" /> Android installation package</div>
        <Link href="/dashboard" className="mt-10 inline-flex items-center gap-2 text-sm font-semibold text-slate-600"><ArrowLeft className="h-4 w-4" /> Open MEDERSUB</Link>
      </div>
    </main>
  );
}
