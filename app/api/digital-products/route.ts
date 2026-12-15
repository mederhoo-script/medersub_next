import { NextResponse } from 'next/server';
import { ahm7Request, getAhm7Config, priceProduct, type Ahm7Product } from '@/lib/ahm7';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const config = await getAhm7Config();
    if (!config.enabled || config.exchange_rate <= 0) {
      return NextResponse.json({ok:true,enabled:false,products:[]});
    }
    const url = new URL(req.url);
    const page = Math.max(1,Math.min(100,Number(url.searchParams.get('page') || 1)));
    const search = url.searchParams.get('search')?.trim();
    const category = url.searchParams.get('category')?.trim();
    const query = new URLSearchParams({page:String(page),limit:'100'});
    if (search) query.set('search',search);
    if (category) query.set('category',category);
    const result = await ahm7Request<{ok:boolean;page:number;limit:number;total:number;products:Ahm7Product[]}>(`/products?${query.toString()}`);
    const products = (result.products || []).map(product => {
      const price = priceProduct(product,config);
      return {
        id:product.id,name:product.name,description:product.description || '',category:product.category || 'General',
        imageUrl:product.imageUrl ? `https://api.ahm7official.store${product.imageUrl}` : null,
        inStock:product.inStock !== false,stock:product.unlimited ? null : Number(product.stock || 0),
        unlimited:product.unlimited === true,deliveryType:product.deliveryType || 'instant',
        buyerInfoRequired:product.buyerInfoRequired === true,buyerInfoPrompt:product.buyerInfoPrompt || '',
        instructions:product.instructions || '',termsAndConditions:product.termsAndConditions || '',
        minQuantity:Number(product.minQuantity || 1) || 1,maxQuantity:Number(product.maxQuantity || 100) || 100,
        soldCount:Number(product.soldCount || 0),ratingAverage:Number(product.ratingAverage || 0),
        reviewCount:Number(product.reviewCount || 0),popularOnWeb:product.popularOnWeb === true,
        hasDiscount:product.hasDiscount === true,discountExpiresAt:product.discountExpiresAt || null,
        unitPriceNgn:price.sellingNgn,originalPriceNgn:price.originalNgn,
        available:product.inStock !== false && (product.unlimited === true || Number(product.stock || 0) > 0),
      };
    });
    return NextResponse.json({ok:true,enabled:true,page:result.page,total:result.total,products});
  } catch(error) {
    console.error('[AHM7 catalogue]',error);
    return NextResponse.json({ok:false,error:'Unable to load digital products right now.'},{status:502});
  }
}
