import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { ahm7Request, ahm7OrderStatus, Ahm7ApiError, unwrapAhm7Order } from '@/lib/ahm7';

export const dynamic='force-dynamic';
type Context={params:Promise<{reference:string}>};
export async function GET(_req:Request,{params}:Context){
  if(!await requireAdmin())return NextResponse.json({ok:false,error:'Forbidden'},{status:403});
  const {reference}=await params;
  const {data,error}=await supabaseAdmin.from('ahm7_orders').select('*').eq('reference',decodeURIComponent(reference)).maybeSingle();
  if(error)return NextResponse.json({ok:false,error:error.message},{status:500});
  if(!data)return NextResponse.json({ok:false,error:'Order not found.'},{status:404});
  return NextResponse.json({ok:true,order:data});
}
export async function PATCH(req:Request,{params}:Context){
  if(!await requireAdmin())return NextResponse.json({ok:false,error:'Forbidden'},{status:403});
  const {reference}=await params;
  const body=await req.json().catch(()=>({}));
  const action=String(body.action||'');
  const {data:order,error}=await supabaseAdmin.from('ahm7_orders').select('reference,order_type,status,fulfillment_status').eq('reference',decodeURIComponent(reference)).maybeSingle();
  if(error||!order)return NextResponse.json({ok:false,error:'Order not found.'},{status:404});
  if(order.order_type!=='manual')return NextResponse.json({ok:false,error:'Only manual orders can be managed here.'},{status:400});
  if(action==='deliver'){
    const delivery=String(body.deliveryDetails||'').trim();
    if(!delivery||delivery.length>10000)return NextResponse.json({ok:false,error:'Enter delivery details (maximum 10,000 characters).'},{status:400});
    const {data,error:fulfillError}=await supabaseAdmin.rpc('fulfill_manual_ahm7_order',{p_reference:order.reference,p_delivery_data:{details:delivery}});
    if(fulfillError)return NextResponse.json({ok:false,error:fulfillError.message},{status:409});
    return NextResponse.json({ok:true,order:data});
  }
  if(action==='cancel'){
    const {data,error:cancelError}=await supabaseAdmin.rpc('cancel_manual_ahm7_order',{p_reference:order.reference});
    if(cancelError)return NextResponse.json({ok:false,error:cancelError.message},{status:409});
    return NextResponse.json({ok:true,order:data,message:'Order cancelled and customer wallet refunded.'});
  }
  if(action==='processing'){
    if(order.status!=='pending')return NextResponse.json({ok:false,error:'Only pending orders can be marked processing.'},{status:409});
    const {data,error:updateError}=await supabaseAdmin.from('ahm7_orders').update({fulfillment_status:'processing',supplier_status:'admin_processing',updated_at:new Date().toISOString()}).eq('reference',order.reference).eq('order_type','manual').eq('status','pending').select('*').single();
    if(updateError)return NextResponse.json({ok:false,error:updateError.message},{status:409});
    return NextResponse.json({ok:true,order:data});
  }
  return NextResponse.json({ok:false,error:'Unknown manual fulfilment action.'},{status:400});
}
export async function POST(_req:Request,{params}:Context){
  if(!await requireAdmin())return NextResponse.json({ok:false,error:'Forbidden'},{status:403});
  const {reference}=await params;
  const {data:order,error}=await supabaseAdmin.from('ahm7_orders').select('*').eq('reference',decodeURIComponent(reference)).maybeSingle();
  if(error||!order)return NextResponse.json({ok:false,error:'Order not found.'},{status:404});
  if(order.order_type==='manual')return NextResponse.json({ok:false,error:'Manual orders must be fulfilled from the admin delivery controls; they are never submitted to AHM7 automatically.'},{status:409});
  if(order.status!=='pending')return NextResponse.json({ok:true,status:order.status,order});
  try{
    const supplierPayload=order.supplier_order_id
      ? await ahm7Request<Record<string,unknown>>(`/orders/${encodeURIComponent(order.supplier_order_id)}`,{},true)
      : await ahm7Request<Record<string,unknown>>('/orders',{method:'POST',headers:{'Idempotency-Key':order.reference},body:JSON.stringify({productId:order.product_id,quantity:order.quantity,currency:'usdt',customerRef:order.reference})},true);
    const supplier=unwrapAhm7Order(supplierPayload);
    const rawStatus=String(supplier.status||supplier.orderStatus||'pending').toLowerCase();
    const status=ahm7OrderStatus(rawStatus);
    const delivery=(supplier.credentials??supplier.delivery??supplier.data??null) as unknown;
    const {data:updated,error:updateError}=await supabaseAdmin.from('ahm7_orders').update({
      status,supplier_status:rawStatus,supplier_response:supplierPayload,delivery_data:status==='success'?delivery:order.delivery_data,updated_at:new Date().toISOString(),
    }).eq('reference',order.reference).select('*').single();
    if(updateError)throw updateError;
    if(status==='failed'){const {error:refundError}=await supabaseAdmin.rpc('refund_ahm7_order',{p_reference:order.reference});if(refundError)throw refundError;}
    return NextResponse.json({ok:true,status,order:updated});
  }catch(error){
    if(error instanceof Ahm7ApiError && error.payload?.refunded===true){
      const {error:saveError}=await supabaseAdmin.from('ahm7_orders').update({status:'pending',supplier_status:'refunded_failure',supplier_response:error.payload,updated_at:new Date().toISOString()}).eq('reference',order.reference);
      if(saveError)return NextResponse.json({ok:false,error:'Supplier refunded the order, but the order record could not be updated.'},{status:500});
      const {error:refundError}=await supabaseAdmin.rpc('refund_ahm7_order',{p_reference:order.reference});
      if(refundError)return NextResponse.json({ok:false,error:'Supplier refunded the order, but customer refund needs reconciliation.'},{status:500});
      return NextResponse.json({ok:true,status:'failed',message:'Supplier failure confirmed and customer wallet refunded.'});
    }
    return NextResponse.json({ok:false,error:error instanceof Error?error.message:'Supplier status check failed.'},{status:502});
  }
}
