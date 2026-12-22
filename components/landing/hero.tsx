'use client';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, ShieldCheck, Zap, Wallet, Smartphone, Check } from 'lucide-react';

const highlights=['Airtime & data across major networks','Bills and subscriptions in one place','Fast, secure wallet payments'];

export default function Hero(){
 return <section className="relative isolate overflow-hidden bg-[#090d1c] pb-16 pt-32 text-white sm:pt-36 lg:pb-24 lg:pt-44">
  <div className="pointer-events-none absolute inset-0 -z-10"><div className="absolute -left-40 top-10 h-[26rem] w-[26rem] rounded-full bg-pink-600/25 blur-[120px]"/><div className="absolute -right-32 top-20 h-[30rem] w-[30rem] rounded-full bg-violet-600/25 blur-[130px]"/><div className="absolute inset-0 opacity-[0.12]" style={{backgroundImage:'linear-gradient(rgba(255,255,255,.12) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.12) 1px,transparent 1px)',backgroundSize:'54px 54px'}}/><div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#090d1c] to-transparent"/></div>
  <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-[1.02fr_.98fr] lg:gap-10">
   <motion.div initial={{opacity:0,y:24}} animate={{opacity:1,y:0}} transition={{duration:.7}}>
    <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-pink-300/20 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold tracking-wide text-pink-100"><span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,.9)]"/> YOUR EVERYDAY DIGITAL PAYMENTS, SIMPLIFIED</div>
    <h1 className="max-w-3xl text-[clamp(2.65rem,6vw,5.25rem)] font-black leading-[1.02] tracking-[-.055em]">Top up. Pay bills. <span className="bg-gradient-to-r from-pink-400 via-fuchsia-300 to-violet-300 bg-clip-text text-transparent">Keep moving.</span></h1>
    <p className="mt-7 max-w-xl text-base leading-8 text-slate-300 sm:text-lg">A simple, secure way to buy airtime and data, pay bills and manage everyday digital services — all from one wallet.</p>
    <div className="mt-9 flex flex-col gap-3 sm:flex-row"><Link href="/register" className="inline-flex items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-pink-600 to-violet-600 px-7 py-4 text-sm font-extrabold text-white shadow-xl shadow-pink-950/40 transition hover:-translate-y-1">Create your account <ArrowRight size={18}/></Link><Link href="/login" className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] px-7 py-4 text-sm font-bold text-white transition hover:bg-white/10">Sign in to Medersub</Link></div>
    <ul className="mt-8 grid gap-3 text-sm text-slate-300 sm:grid-cols-2">{highlights.map(x=><li key={x} className="flex items-center gap-2"><Check size={16} className="shrink-0 text-emerald-400"/>{x}</li>)}</ul>
    <div className="mt-9 flex items-center gap-3 border-t border-white/10 pt-6 text-xs text-slate-400"><ShieldCheck size={18} className="text-emerald-400"/> Secure wallet experience <span className="text-white/20">•</span> Convenient, anytime access</div>
   </motion.div>
   <motion.div initial={{opacity:0,scale:.94,y:20}} animate={{opacity:1,scale:1,y:0}} transition={{duration:.85,delay:.15}} className="relative mx-auto w-full max-w-[590px]">
    <div className="absolute -inset-6 rounded-[3rem] bg-gradient-to-br from-pink-500/25 to-violet-500/25 blur-3xl"/>
    <div className="relative overflow-hidden rounded-[2rem] border border-white/15 bg-white/[0.07] p-2 shadow-2xl shadow-black/40 backdrop-blur-xl sm:rounded-[2.5rem] sm:p-3"><img src="/assets/ui_bubbles.png" alt="Medersub digital services dashboard preview" className="w-full rounded-[1.5rem] object-cover sm:rounded-[2rem]"/></div>
    <motion.div animate={{y:[0,-9,0]}} transition={{duration:4,repeat:Infinity,ease:'easeInOut'}} className="absolute -left-3 top-8 flex items-center gap-3 rounded-2xl border border-white/15 bg-[#151b31]/95 p-3.5 shadow-2xl sm:-left-8 sm:p-4"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300"><Zap size={20}/></span><span><span className="block text-xs font-bold text-white">Quick transactions</span><span className="block text-[11px] text-slate-400">A few taps to get it done</span></span></motion.div>
    <motion.div animate={{y:[0,9,0]}} transition={{duration:4.5,repeat:Infinity,ease:'easeInOut'}} className="absolute -bottom-5 right-1 flex items-center gap-3 rounded-2xl border border-white/15 bg-[#151b31]/95 p-3.5 shadow-2xl sm:-right-6 sm:p-4"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink-400/15 text-pink-300"><Wallet size={20}/></span><span><span className="block text-xs font-bold text-white">One convenient wallet</span><span className="block text-[11px] text-slate-400">Manage your payments simply</span></span></motion.div>
   </motion.div>
  </div>
  <div className="mx-auto mt-20 grid max-w-7xl grid-cols-2 gap-3 px-5 sm:px-8 md:grid-cols-4">{[{icon:Zap,title:'Quick access',sub:'Everyday services'},{icon:ShieldCheck,title:'Secure',sub:'Protected experience'},{icon:Wallet,title:'Wallet-based',sub:'Simple payments'},{icon:Smartphone,title:'Mobile ready',sub:'Use on the go'}].map(({icon:Icon,title,sub})=><div key={title} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.045] p-4 sm:p-5"><Icon className="shrink-0 text-pink-300" size={21}/><div><p className="text-sm font-bold text-white">{title}</p><p className="mt-1 text-[11px] text-slate-400 sm:text-xs">{sub}</p></div></div>)}</div>
 </section>;
}
