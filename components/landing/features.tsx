'use client';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowUpRight, Phone, Wifi, Tv, Lightbulb, GraduationCap, CreditCard, MessageSquare, Ticket } from 'lucide-react';
const services=[
 {icon:Phone,title:'Airtime',desc:'Recharge your line across supported mobile networks.',tag:'Stay connected'},
 {icon:Wifi,title:'Data bundles',desc:'Choose a data plan that fits your everyday needs.',tag:'Browse with ease'},
 {icon:Tv,title:'Cable TV',desc:'Renew your television subscription without the hassle.',tag:'Entertainment'},
 {icon:Lightbulb,title:'Electricity',desc:'Make electricity payments from the convenience of your phone.',tag:'Pay bills'},
 {icon:GraduationCap,title:'Exam pins',desc:'Get access to supported examination and education pins.',tag:'Education'},
 {icon:CreditCard,title:'Recharge pins',desc:'Purchase airtime and recharge pins when you need them.',tag:'Digital pins'},
 {icon:Ticket,title:'Data pins',desc:'Get data vouchers for supported networks and plans.',tag:'Share data'},
 {icon:MessageSquare,title:'Bulk SMS',desc:'Reach multiple recipients with convenient messaging tools.',tag:'Messaging'}
];
export default function Features(){return <section id="features" className="scroll-mt-24 bg-white py-20 sm:py-28"><div className="mx-auto max-w-7xl px-5 sm:px-8">
 <div className="mb-12 flex flex-col gap-5 md:mb-16 md:flex-row md:items-end md:justify-between"><div className="max-w-2xl"><p className="text-xs font-extrabold uppercase tracking-[.22em] text-pink-600">Everything in one place</p><h2 className="mt-4 text-3xl font-black tracking-tight text-slate-950 sm:text-5xl">Your everyday services, <span className="text-pink-600">made easier.</span></h2><p className="mt-5 max-w-xl leading-7 text-slate-500">From quick recharges to essential bill payments, get the services you need in one straightforward place.</p></div><Link href="/register" className="inline-flex w-fit items-center gap-2 text-sm font-bold text-slate-900 hover:text-pink-600">Explore Medersub <ArrowUpRight size={17}/></Link></div>
 <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{services.map(({icon:Icon,title,desc,tag},i)=><motion.article key={title} initial={{opacity:0,y:18}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.15}} transition={{delay:i*.045}} className="group rounded-2xl border border-slate-200/80 bg-white p-6 transition duration-300 hover:-translate-y-1 hover:border-pink-200 hover:shadow-xl hover:shadow-pink-950/[0.06]"><div className="flex items-center justify-between"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-pink-50 text-pink-600 transition group-hover:bg-pink-600 group-hover:text-white"><Icon size={22}/></span><ArrowUpRight size={18} className="text-slate-300 transition group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:text-pink-600"/></div><p className="mt-6 text-[10px] font-extrabold uppercase tracking-[.16em] text-pink-600">{tag}</p><h3 className="mt-2 text-lg font-extrabold text-slate-900">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-500">{desc}</p></motion.article>)}</div>
 </div></section>}
