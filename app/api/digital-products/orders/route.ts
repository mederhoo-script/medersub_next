import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { supabaseAdmin } from '@/lib/supabase-admin';

export const dynamic='force-dynamic';

export async function GET(){
  const store=await cookies();
  const client=createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{
    cookies:{getAll:()=>store.getAll(),setAll:values=>values.forEach(({name,value,options})=>store.set(name,value,options))},
  });
  const {data:{user},error:authError}=await client.auth.getUser();
  if(authError||!user)return NextResponse.json({ok:false,error:'Unauthorized'},{status:401});
  const {data,error}=await supabaseAdmin.from('ahm7_orders')
    .select('reference,product_id,product_name,quantity,status,order_type,fulfillment_status,supplier_status,delivery_data,charged_amount_ngn,created_at,updated_at,refunded_at')
    .eq('user_id',user.id).order('created_at',{ascending:false}).limit(100);
  if(error)return NextResponse.json({ok:false,error:'Unable to load your digital product orders.'},{status:500});
  return NextResponse.json({ok:true,orders:data||[]});
}
