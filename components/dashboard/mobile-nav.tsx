'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {Home,Settings,History,User,ShoppingBag,ShieldAlert} from 'lucide-react';
import clsx from 'clsx';
import {useEffect,useState} from 'react';
import {supabase} from '@/lib/supabase';

const baseItems=[
 {icon:Home,label:'Home',href:'/dashboard'},
 {icon:ShoppingBag,label:'Store',href:'/dashboard/digital-products'},
 {icon:History,label:'Orders',href:'/dashboard/digital-products/orders'},
 {icon:History,label:'History',href:'/dashboard/history'},
 {icon:User,label:'Me',href:'/dashboard/profile'},
 {icon:Settings,label:'Settings',href:'/dashboard/settings'},
];

export default function MobileNav(){
 const pathname=usePathname();const [isAdmin,setIsAdmin]=useState(false);
 useEffect(()=>{let active=true;(async()=>{const {data:{user}}=await supabase.auth.getUser();if(!user)return;const {data}=await supabase.from('profiles').select('role').eq('id',user.id).single();if(active&&data?.role?.toUpperCase()==='ADMIN')setIsAdmin(true);})();return()=>{active=false;};},[]);
 const items=isAdmin?[...baseItems,{icon:ShieldAlert,label:'Admin',href:'/admin'}]:baseItems;
 return <div className="md:hidden fixed bottom-0 inset-x-0 z-[60] border-t border-gray-200 bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
  <nav className={`grid ${isAdmin?'grid-cols-7':'grid-cols-6'} items-stretch gap-0 px-1 py-2`}>
   {items.map(item=>{const active=pathname===item.href||pathname.startsWith(item.href+'/');return <Link key={item.href} href={item.href} aria-label={item.label} className={clsx("flex min-w-0 w-full flex-col items-center justify-center gap-1 rounded-lg px-0 py-1.5",active?"bg-blue-50 text-blue-600":"text-gray-500")}><item.icon className="h-4 w-4 shrink-0"/><span className="w-full truncate text-center text-[9px] leading-tight font-medium">{item.label}</span></Link>;})}
  </nav>
 </div>;
}
