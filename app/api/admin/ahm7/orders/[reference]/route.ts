import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { ahm7Request, ahm7OrderStatus, Ahm7ApiError, unwrapAhm7Order } from '@/lib/ahm7';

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
  try{
    // If the original request timed out before returning an order ID, replay the same
    // idempotency key. AHM7 documents that this returns the original order without charging twice.
    const supplierPayload=order.supplier_order_id
      ? await ahm7Request<Record<string,unknown>>(`/orders/${encodeURIComponent(order.supplier_order_id)}`,{},true)
      : await ahm7Request<Record<string,unknown>>('/orders',{
          method:'POST',
          headers:{'Idempotency-Key':order.reference},
          body:JSON.stringify({
            productId:order.product_id,
            quantity:order.quantity,
            currency:'usdt',
            customerRef:order.reference,
          }),
        },true);
    const supplier=unwrapAhm7Order(supplierPayload);
    const rawStatus=String(supplier.status||supplier.orderStatus||'pending').toLowerCase();
    const status=ahm7OrderStatus(rawStatus);
    const delivery=(supplier.credentials??supplier.delivery??supplier.data??null) as unknown;
    const {data:updated,error:updateError}=await supabaseAdmin.from('ahm7_orders').update({
      status,supplier_status:rawStatus,supplier_response:supplierPayload,delivery_data:status==='success'?delivery:order.delivery_data,updated_at:new Date().toISOString(),
    }).eq('reference',order.reference).select('*').single();
    if(updateError)throw updateError;
    if(status==='failed'){
      const {error:refundError}=await supabaseAdmin.rpc('refund_ahm7_order',{p_reference:order.reference});
      if(refundError)throw refundError;
    }
    return NextResponse.json({ok:true,status,order:updated});
  }catch(error){
    if(error instanceof Ahm7ApiError && error.payload?.refunded === true){
      const {error:saveError}=await supabaseAdmin.from('ahm7_orders').update({
        status:'pending',supplier_status:'refunded_failure',supplier_response:error.payload,updated_at:new Date().toISOString(),
      }).eq('reference',order.reference);
      if(saveError)return NextResponse.json({ok:false,error:'Supplier refunded the order, but Medersub could not update the order record. Please retry reconciliation.'},{status:500});
      const {error:refundError}=await supabaseAdmin.rpc('refund_ahm7_order',{p_reference:order.reference});
      if(refundError)return NextResponse.json({ok:false,error:'Supplier refunded the order, but the customer refund needs reconciliation.'},{status:500});
      return NextResponse.json({ok:true,status:'failed',message:'Supplier failure confirmed and customer wallet refunded.'});
    }
    return NextResponse.json({ok:false,error:error instanceof Error?error.message:'Supplier status check failed.'},{status:502});
  }
}
