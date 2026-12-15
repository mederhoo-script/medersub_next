import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { ahm7Request } from '@/lib/ahm7';

export const dynamic='force-dynamic';

export async function GET(_req:Request,{params}:{params:Promise<{reference:string}>}){
  if(!await requireAdmin())return NextResponse.json({ok:false,error:'Forbidden'},{status:403});
  const {reference}=await params;
  const {data,error}=await supabaseAdmin.from('ahm7_orders').select('*').eq('reference',decodeURIComponent(reference)).maybeSingle();
  if(error)return NextResponse.json({ok:false,error:error.message},{status:500});
  if(!data)return NextResponse.json({ok:false,error:'Order not found.'},{status:404});
  return NextResponse.json({ok:true,order:data});
}

export async function POST(_req:Request,{params}:{params:Promise<{reference:string}>}){
  if(!await requireAdmin())return NextResponse.json({ok:false,error:'Forbidden'},{status:403});
  const {reference}=await params;
  const {data:order,error}=await supabaseAdmin.from('ahm7_orders').select('*').eq('reference',decodeURIComponent(reference)).maybeSingle();
  if(error||!order)return NextResponse.json({ok:false,error:'Order not found.'},{status:404});
  if(order.status!=='pending')return NextResponse.json({ok:true,status:order.status,order});
  if(!order.supplier_order_id)return NextResponse.json({ok:false,error:'Supplier has not returned an order ID. This order must be checked using its customer reference with AHM7 support; it will not be resubmitted automatically.'},{status:409});
  try{
    const supplier=await ahm7Request<Record<string,unknown>>(`/orders/${encodeURIComponent(order.supplier_order_id)}`,{},true);
    const rawStatus=String(supplier.status||supplier.orderStatus||'pending').toLowerCase();
    const successful=['success','completed','delivered'].includes(rawStatus);
    const failed=['failed','failure','error','rejected','cancelled','canceled'].includes(rawStatus);
    const status=successful?'success':failed?'failed':'pending';
    const delivery=(supplier.credentials||supplier.delivery||supplier.data||null) as Record<string,unknown>|null;
    const {data:updated,error:updateError}=await supabaseAdmin.from('ahm7_orders').update({
      status,supplier_status:rawStatus,supplier_response:supplier,delivery_data:successful?delivery:order.delivery_data,updated_at:new Date().toISOString(),
    }).eq('reference',order.reference).select('*').single();
    if(updateError)throw updateError;
    if(failed){
      const {error:refundError}=await supabaseAdmin.rpc('refund_ahm7_order',{p_reference:order.reference});
      if(refundError)throw refundError;
    }
    return NextResponse.json({ok:true,status,order:updated});
  }catch(error){
    return NextResponse.json({ok:false,error:error instanceof Error?error.message:'Supplier status check failed.'},{status:502});
  }
}
