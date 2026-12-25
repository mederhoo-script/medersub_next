export type PricingSettings={
 markup?:number|string;
 data_profit_up_to_1gb?:number|string;
 data_profit_up_to_3gb?:number|string;
 data_profit_up_to_5gb?:number|string;
 data_profit_up_to_10gb?:number|string;
 data_profit_over_10gb?:number|string;
 education_profit_per_pin?:number|string;
 data_profit_by_network?:Record<string,Partial<Record<'up_to_1gb'|'up_to_3gb'|'up_to_5gb'|'up_to_10gb'|'over_10gb',number|string>>>;
};
type Bucket='up_to_1gb'|'up_to_3gb'|'up_to_5gb'|'up_to_10gb'|'over_10gb';
const buckets:Array<{key:Bucket;fallback:number}>=[
 {key:'up_to_1gb',fallback:10},{key:'up_to_3gb',fallback:20},{key:'up_to_5gb',fallback:30},{key:'up_to_10gb',fallback:50},{key:'over_10gb',fallback:100}
];
const normalizeNetwork=(value?:string)=>{const cleaned=String(value??'').trim().replace(/[_\\-\\s]+/g,'').toUpperCase();if(!cleaned)return '';if(cleaned.includes('T2MOBILE')||cleaned.includes('9MOBILE')||cleaned.includes('9MO')||cleaned.includes('T2M'))return 'T2MOBILE';return cleaned;};
const nonNegative=(value:unknown,fallback:number)=>{const n=Number(value);return Number.isFinite(n)&&n>=0?n:fallback;};
const legacyBucket=(size:number)=>size<1?'up_to_1gb':size<=3?'up_to_3gb':size<=5?'up_to_5gb':size<=10?'up_to_10gb':'over_10gb';
const resolveBucket=(size:number)=>{
 const exact=(target:number)=>Math.abs(size-target)<0.000001;
 if(size<1)return 'under_1gb';
 if(exact(1))return 'exactly_1gb';
 if(size<10){const lower=Math.floor(size);return exact(lower)?`exactly_${lower}gb`:`between_${lower}_${lower+1}gb`;}
 return exact(10)?'exactly_10gb':'over_10gb';
};
const fallbackFor=(bucket:string)=>bucket==='under_1gb'?10:bucket==='over_10gb'?100:Number(bucket.match(/(?:between_\\d+_|exactly_)(\\d+)/)?.[1]||1)<=3?20:Number(bucket.match(/(?:between_\\d+_|exactly_)(\\d+)/)?.[1]||1)<=5?30:50;
export function calculateDataProfit(planName:string,settings:PricingSettings={},network?:string){
 const name=planName.toLowerCase().replace(/\\s/g,'');const match=name.match(/(\\d+(?:\\.\\d+)?)(mb|gb|tb)/);
 if(!match)return nonNegative(settings.markup,0);
 const value=Number(match[1]);const unit=match[2];let size=value;if(unit==='mb')size=value/1024;else if(unit==='tb')size=value*1024;
 const bucket=resolveBucket(size);const fallback=fallbackFor(bucket);const key=normalizeNetwork(network);
 const override=settings.data_profit_by_network?.[key]||settings.data_profit_by_network?.[key.toLowerCase()];
 const old=legacyBucket(size);
 if(override?.[bucket]!==undefined)return nonNegative(override[bucket],fallback);
 if(override?.[old]!==undefined)return nonNegative(override[old],fallback);
 const values=settings as Record<string,unknown>;
 return nonNegative(values[`data_profit_${bucket}`]??values[`data_profit_${old}`],fallback);
}
export const educationProfitPerPin=(settings:PricingSettings={})=>nonNegative(settings.education_profit_per_pin,20);
export const globalMarkup=(settings:PricingSettings={})=>nonNegative(settings.markup,0);
