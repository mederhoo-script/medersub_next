'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Menu, X, ArrowUpRight } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

const links = [{label:'Services',href:'#features'},{label:'How it works',href:'#how-it-works'},{label:'Pricing',href:'#pricing'},{label:'API',href:'#api'}];

export default function Navbar() {
  const [open,setOpen]=useState(false);
  const [scrolled,setScrolled]=useState(false);
  useEffect(()=>{const onScroll=()=>setScrolled(window.scrollY>12);onScroll();window.addEventListener('scroll',onScroll,{passive:true});return()=>window.removeEventListener('scroll',onScroll)},[]);
  return <header className="fixed inset-x-0 top-0 z-50 px-3 sm:px-6">
    <nav className={`mx-auto mt-3 flex max-w-7xl items-center justify-between rounded-2xl border px-4 py-3 transition-all duration-300 sm:px-6 ${scrolled?'border-slate-200/80 bg-white/90 shadow-lg shadow-slate-900/5 backdrop-blur-xl':'border-white/15 bg-slate-950/45 backdrop-blur-lg'}`}>
      <Link href="/" aria-label="Medersub home" className="flex items-center"><Image src="/assets/medersub-logo.svg" alt="MederSub" width={110} height={90} priority className="h-12 w-auto object-contain"/></Link>
      <div className="hidden items-center gap-8 md:flex">{links.map(link=><a key={link.href} href={link.href} className={`text-sm font-semibold transition-colors ${scrolled?'text-slate-600 hover:text-pink-600':'text-white/80 hover:text-white'}`}>{link.label}</a>)}</div>
      <div className="hidden items-center gap-3 md:flex"><Link href="/login" className={`rounded-xl px-4 py-2.5 text-sm font-bold transition ${scrolled?'text-slate-700 hover:bg-slate-100':'text-white hover:bg-white/10'}`}>Log in</Link><Link href="/register" className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-pink-600 to-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-pink-600/20 transition hover:-translate-y-0.5">Get started <ArrowUpRight size={16}/></Link></div>
      <button type="button" onClick={()=>setOpen(!open)} aria-label={open?'Close menu':'Open menu'} aria-expanded={open} className={`rounded-xl p-2 md:hidden ${scrolled?'text-slate-800':'text-white'}`}>{open?<X size={23}/>:<Menu size={23}/>}</button>
    </nav>
    <AnimatePresence>{open&&<motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-8}} className="mx-3 mt-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl md:hidden"><div className="flex flex-col">{links.map(link=><a key={link.href} href={link.href} onClick={()=>setOpen(false)} className="rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">{link.label}</a>)}<div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3"><Link href="/login" onClick={()=>setOpen(false)} className="rounded-xl border border-slate-200 px-4 py-3 text-center text-sm font-bold text-slate-700">Log in</Link><Link href="/register" onClick={()=>setOpen(false)} className="rounded-xl bg-pink-600 px-4 py-3 text-center text-sm font-bold text-white">Get started</Link></div></div></motion.div>}</AnimatePresence>
  </header>;
}
