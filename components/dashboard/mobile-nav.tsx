'use client';
import Link from 'next/link';
import {usePathname,useRouter} from 'next/navigation';
import {Home,Settings,History,CreditCard,User,LogOut,ShoppingBag,ShieldAlert} from 'lucide-react';
import clsx from 'clsx';
import {useEffect,useState} from 'react';
import {supabase} from '@/lib/supabase';

const baseItems=[
 {icon:Home,label:'Home',href:'/dashboard'},
 {icon:ShoppingBag,label:'Products',href:'/dashboard/digital-products'},
 {icon:History,label:'Orders',href:'/dashboard/digital-products/orders'},
 {icon:History,label:'History',href:'/dashboard/history'},
 {icon:CreditCard,label:'Finance',href:'/dashboard/finance'},
 {icon:User,label:'Me',href:'/dashboard/profile'},
 {icon:Settings,label:'Settings',href:'/dashboard/settings'},
];

export default function MobileNav(){
 const pathname=usePathname();const router=useRouter();const [loggingOut,setLoggingOut]=useState(false);const [isAdmin,setIsAdmin]=useState(false);
 useEffect(()=>{let active=true;(async()=>{const {data:{user}}=await supabase.auth.getUser();if(!user)return;const {data}=await supabase.from('profiles').select('role').eq('id',user.id).single();if(active&&data?.role?.toUpperCase()==='ADMIN')setIsAdmin(true);})();return()=>{active=false;};},[]);
 const items=isAdmin?[...baseItems,{icon:ShieldAlert,label:'Admin',href:'/admin'},{icon:ShoppingBag,label:'AHM7',href:'/admin/ahm7'}]:baseItems;
 const handleLogout=async()=>{if(loggingOut)return;setLoggingOut(true);await supabase.auth.signOut();router.push('/login');};
 return <div className="md:hidden fixed bottom-0 inset-x-0 z-[60] border-t border-gray-200 bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
  <nav className="flex items-stretch gap-1 overflow-x-auto overscroll-x-contain px-2 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
   {items.map(item=>{const active=pathname===item.href||pathname.startsWith(item.href+'/');return <Link key={item.href} href={item.href} className={clsx("flex min-w-[64px] shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-2 py-1.5",active?"bg-blue-50 text-blue-600":"text-gray-500")}><item.icon className="h-5 w-5"/><span className="max-w-[72px] truncate text-[10px] font-medium">{item.label}</span></Link>;})}
   <button onClick={handleLogout} disabled={loggingOut} className="flex min-w-[64px] shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-red-500 disabled:opacity-50"><LogOut className="h-5 w-5"/><span className="text-[10px] font-medium">{loggingOut?'Wait…':'Logout'}</span></button>
  </nav>
 </div>;
}
