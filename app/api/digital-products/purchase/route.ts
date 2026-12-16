import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { TRANSACTION_PIN_PATTERN, verifyTransactionPin } from '@/lib/transaction-pin';
import { ahm7Request, ahm7OrderStatus, Ahm7ApiError, getAhm7Config, priceProduct, productAvailable, unwrapAhm7Order, type Ahm7Product } from '@/lib/ahm7';

export const dynamic = 'force-dynamic';

async function authenticatedUserId() {
  const store = await cookies();
  const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: { getAll: () => store.getAll(), setAll: values => values.forEach(({name,value,options}) => store.set(name,value,options)) },
  });
  const {data:{user},error}=await client.auth.getUser();
  return error || !user ? null : user.id;
}
const jsonError=(error:string,status:number)=>NextResponse.json({ok:false,error},{status});

export async function POST(req:Request) {
  try {
    const userId=await authenticatedUserId();
    if(!userId) return jsonError('Unauthorized',401);
    const body=await req.json();
    const productId=String(body.productId||'').trim();
    const quantity=Number(body.quantity||1);
    const pin=String(body.transactionPin||'');
    const idempotencyKey=String(body.idempotencyKey||'');
    const buyerInfo=String(body.buyerInfo||'').trim();
    if(!productId) return jsonError('Choose a product.',400);
    if(!Number.isSafeInteger(quantity)||quantity<1||quantity>100) return jsonError('Invalid quantity.',400);
    if(!TRANSACTION_PIN_PATTERN.test(pin)) return jsonError('Enter your 4-digit transaction PIN.',400);
    if(!/^[a-zA-Z0-9-]{16,80}$/.test(idempotencyKey)) return jsonError('A valid purchase reference is required. Please try again.',400);
    if(buyerInfo.length>2000) return jsonError('Customer information is too long.',400);

    const {data:profile,error:profileError}=await supabaseAdmin.from('profiles').select('transaction_pin_hash,transaction_pin_changed').eq('id',userId).single();
    if(profileError||!profile) return jsonError('User profile not found.',404);
    if(!profile.transaction_pin_hash||!profile.transaction_pin_changed) return jsonError('Set and change your transaction PIN before purchasing.',403);
    if(!verifyTransactionPin(pin,profile.transaction_pin_hash)) return jsonError('Invalid transaction PIN.',401);

    const config=await getAhm7Config();
    if(!config.enabled||config.exchange_rate<=0) return jsonError('Digital products are currently unavailable.',503);
    const result=await ahm7Request<{products:Ahm7Product[];ok:boolean}>('/products?limit=100&page=1');
    const product=(result.products||[]).find(item=>item.id===productId);
    if(!product) return jsonError('This product is no longer available. Refresh the catalogue.',404);
    if(!productAvailable(product)) return jsonError('This product is out of stock.',409);
    const manual=product.deliveryType==='manual'||product.buyerInfoRequired===true;
    if(product.buyerInfoRequired&&!buyerInfo) return jsonError(product.buyerInfoPrompt||'Enter the customer information required for this product.',400);
    if(!manual&&buyerInfo) return jsonError('Customer information is not required for this product.',400);
    const min=Math.max(1,Number(product.minQuantity||1));
    const max=Number(product.maxQuantity||0)>0?Number(product.maxQuantity):100;
    if(quantity<min||quantity>max) return jsonError(`Quantity must be between ${min} and ${max}.`,400);
    if(!product.unlimited&&Number(product.stock||0)<quantity) return jsonError('Not enough stock for this quantity.',409);

    const pricing=priceProduct(product,config);
    if(!Number.isFinite(pricing.unitUsdt)||pricing.unitUsdt<=0||!Number.isFinite(pricing.sellingNgn)||pricing.sellingNgn<=0)
      return jsonError('This product does not have a valid price.',400);
    const supplierCost=pricing.costNgn*quantity;
    const charge=pricing.sellingNgn*quantity;
    const profit=charge-supplierCost;
    const reference=`AHM7-${idempotencyKey}`;
    if(manual) {
      const {data:manualOrder,error:manualReserveError}=await supabaseAdmin.rpc('reserve_ahm7_manual_order',{
        p_reference:reference,p_user_id:userId,p_product_id:product.id,p_product_name:product.name,
        p_product_snapshot:product,p_quantity:quantity,p_supplier_unit_usdt:pricing.unitUsdt,
        p_supplier_cost_ngn:supplierCost,p_exchange_rate:config.exchange_rate,
        p_markup_percent:config.markup_percent,p_charged_amount_ngn:charge,p_profit_ngn:profit,
        p_buyer_info:buyerInfo,
      });
      if(manualReserveError) {
        if(manualReserveError.message.toLowerCase().includes('insufficient')) return jsonError('Insufficient wallet balance.',400);
        throw manualReserveError;
      }
      if(manualOrder.status==='failed') return NextResponse.json({ok:true,order:{reference,status:'failed',amountNgn:manualOrder.charged_amount_ngn}});
      if(manualOrder.status==='success') return NextResponse.json({ok:true,order:{reference,status:'success',amountNgn:manualOrder.charged_amount_ngn,delivery:manualOrder.delivery_data}});
      return NextResponse.json({ok:true,order:{reference,status:'pending',amountNgn:manualOrder.charged_amount_ngn,message:'Payment successful. Your order is now awaiting manual fulfilment.'}});
    }
    const {data:order,error:reserveError}=await supabaseAdmin.rpc('reserve_ahm7_order',{
      p_reference:reference,p_user_id:userId,p_product_id:product.id,p_product_name:product.name,
      p_product_snapshot:product,p_quantity:quantity,p_supplier_unit_usdt:pricing.unitUsdt,
      p_supplier_cost_ngn:supplierCost,p_exchange_rate:config.exchange_rate,
      p_markup_percent:config.markup_percent,p_charged_amount_ngn:charge,p_profit_ngn:profit,
    });
    if(reserveError) {
      if(reserveError.message.toLowerCase().includes('insufficient')) return jsonError('Insufficient wallet balance.',400);
      throw reserveError;
    }
    if(order.status==='success'||order.status==='failed') return NextResponse.json({ok:true,order:{reference,status:order.status,amountNgn:order.charged_amount_ngn}});
    if(order.supplier_order_id||order.supplier_response) return NextResponse.json({ok:true,order:{reference,status:'pending',amountNgn:charge,message:'Your order is being reconciled. Do not submit another purchase.'}});

    try {
      const supplierPayload=await ahm7Request<Record<string,unknown>>('/orders',{
        method:'POST',headers:{'Idempotency-Key':reference},
        body:JSON.stringify({productId:product.id,quantity,currency:'usdt',customerRef:reference}),
      },true);
      const supplier=unwrapAhm7Order(supplierPayload);
      const rawStatus=String(supplier.status||supplier.orderStatus||'pending').toLowerCase();
      const nextStatus=ahm7OrderStatus(rawStatus);
      const supplierOrderId=String(supplier.orderId||'')||null;
      const delivery=(supplier.credentials??supplier.delivery??supplier.data??null) as unknown;
      const {error:updateError}=await supabaseAdmin.from('ahm7_orders').update({
        status:nextStatus,supplier_status:rawStatus,supplier_order_id:supplierOrderId,
        supplier_response:supplierPayload,delivery_data:nextStatus==='success'?delivery:null,
        fulfillment_status:'not_required',updated_at:new Date().toISOString(),
      }).eq('reference',reference).eq('user_id',userId);
      if(updateError) throw updateError;
      if(nextStatus==='failed') {
        const {error:refundError}=await supabaseAdmin.rpc('refund_ahm7_order',{p_reference:reference});
        if(refundError) throw refundError;
      }
      return NextResponse.json({ok:true,order:{reference,status:nextStatus,amountNgn:charge,delivery:nextStatus==='success'?delivery:null,message:nextStatus==='pending'?'Supplier is processing your order.':undefined}});
    } catch(supplierError) {
      if(supplierError instanceof Ahm7ApiError && supplierError.payload?.refunded === true) {
        const {error:saveError}=await supabaseAdmin.from('ahm7_orders').update({
          status:'pending',supplier_status:'refunded_failure',supplier_response:supplierError.payload,
          updated_at:new Date().toISOString(),
        }).eq('reference',reference).eq('user_id',userId);
        if(saveError) throw saveError;
        const {error:refundError}=await supabaseAdmin.rpc('refund_ahm7_order',{p_reference:reference});
        if(refundError) throw refundError;
        return NextResponse.json({ok:true,order:{reference,status:'failed',amountNgn:charge,message:'Supplier delivery failed. Your Medersub wallet has been refunded.'}});
      }
      const message=supplierError instanceof Error?supplierError.message:'Supplier request outcome is unknown.';
      await supabaseAdmin.from('ahm7_orders').update({status:'pending',supplier_status:'unknown',supplier_response:{error:message,requires_reconciliation:true},updated_at:new Date().toISOString()}).eq('reference',reference).eq('user_id',userId);
      return NextResponse.json({ok:true,order:{reference,status:'pending',amountNgn:charge,message:'Payment reserved. Supplier confirmation is pending; please do not purchase again.'}});
    }
  } catch(error) {
    console.error('[AHM7 purchase]',error);
    return NextResponse.json({ok:false,error:error instanceof Error?error.message:'Unable to process purchase.'},{status:500});
  }
}
