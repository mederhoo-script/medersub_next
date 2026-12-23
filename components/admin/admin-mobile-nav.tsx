'use client';
import Link from 'next/link';
import {usePathname,useRouter} from 'next/navigation';
import {Home,Users,FileText,Settings,Wallet,LogOut,Send,Gift,ShoppingBag,Store,ArrowLeftRight,Activity} from 'lucide-react';
import clsx from 'clsx';
import {supabase} from '@/lib/supabase';
import {useState} from 'react';

const navItems=[
 {icon:Home,label:'Home',href:'/admin'},
 {icon:Users,label:'Users',href:'/admin/users'},
 {icon:Send,label:'Telegram',href:'/admin/telegram-users'},
 {icon:Gift,label:'Rewards',href:'/admin/rewards'},
 {icon:Wallet,label:'Services',href:'/admin/services'},
 {icon:FileText,label:'Trans',href:'/admin/transactions'},
 {icon:ArrowLeftRight,label:'Wallet',href:'/admin/wallet-adjustments'},
 {icon:Activity,label:'Prices',href:'/admin/supplier-prices'},
 {icon:ShoppingBag,label:'AHM7 Orders',href:'/admin/ahm7/orders'},
 {icon:Settings,label:'Settings',href:'/admin/settings'},
 {icon:Store,label:'AHM7 Setup',href:'/admin/ahm7'},
 {icon:ShoppingBag,label:'Products',href:'/dashboard/digital-products'},
];
export default function AdminMobileNav(){
 const pathname=usePathname();const router=useRouter();const [loggingOut,setLoggingOut]=useState(false);
 const handleLogout=async()=>{if(loggingOut)return;setLoggingOut(true);await supabase.auth.signOut();router.push('/login');};
 return <div className="md:hidden fixed bottom-0 inset-x-0 z-[60] border-t border-slate-800 bg-slate-900/95 text-white backdrop-blur pb-[env(safe-area-inset-bottom)]"><nav className="flex items-stretch gap-0.5 overflow-x-auto overscroll-x-contain px-1.5 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{navItems.map(item=>{const active=pathname===item.href||pathname.startsWith(item.href+'/');return <Link key={item.href} href={item.href} className={clsx("flex min-w-[56px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 py-1",active?"bg-blue-600 text-white":"text-slate-300")}><item.icon className="h-4 w-4"/><span className="max-w-[76px] truncate text-[9px] font-medium">{item.label}</span></Link>;})}<button onClick={handleLogout} disabled={loggingOut} className="flex min-w-[56px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-md px-1.5 py-1 text-red-300 disabled:opacity-50"><LogOut className="h-4 w-4"/><span className="text-[9px] font-medium">Logout</span></button></nav></div>;
}
