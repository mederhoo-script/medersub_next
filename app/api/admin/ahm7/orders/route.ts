import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { supabaseAdmin } from '@/lib/supabase-admin';
export const dynamic='force-dynamic';
export async function GET(){
  if(!await requireAdmin())return NextResponse.json({ok:false,error:'Forbidden'},{status:403});
  const {data,error}=await supabaseAdmin.from('ahm7_orders')
    .select('reference,user_id,product_id,product_name,quantity,status,order_type,fulfillment_status,supplier_status,supplier_order_id,charged_amount_ngn,supplier_cost_ngn,exchange_rate,markup_percent,profit_ngn,wallet_before,wallet_after,created_at,updated_at,refunded_at')
    .order('created_at',{ascending:false}).limit(200);
  if(error)return NextResponse.json({ok:false,error:'Unable to load AHM7 orders.'},{status:500});
  return NextResponse.json({ok:true,orders:data||[]});
}
