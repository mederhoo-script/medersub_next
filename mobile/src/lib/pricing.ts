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
const normalizeNetwork=(value?:string)=>{const cleaned=String(value??'').trim().replace(/[_\-\s]+/g,'').toUpperCase();if(!cleaned)return '';if(cleaned.includes('T2MOBILE')||cleaned.includes('9MOBILE')||cleaned.includes('9MO')||cleaned.includes('T2M'))return 'T2MOBILE';return cleaned;};
const nonNegative=(value:unknown,fallback:number)=>{const n=Number(value);return Number.isFinite(n)&&n>=0?n:fallback;};
export function calculateDataProfit(planName:string,settings:PricingSettings={},network?:string){
 const name=planName.toLowerCase().replace(/\s/g,'');const match=name.match(/(\d+(?:\.\d+)?)(mb|gb|tb)/);
 if(!match)return nonNegative(settings.markup,0);
 const value=Number(match[1]);const unit=match[2];let size=value;if(unit==='mb')size=value/1024;else if(unit==='tb')size=value*1024;
 const bucket=buckets.find(x=>size<=(x.key==='up_to_1gb'?1:x.key==='up_to_3gb'?3:x.key==='up_to_5gb'?5:x.key==='up_to_10gb'?10:Infinity))?.key||'over_10gb';
 const fallback=buckets.find(x=>x.key===bucket)?.fallback||10;const key=normalizeNetwork(network);
 const override=settings.data_profit_by_network?.[key]||settings.data_profit_by_network?.[key.toLowerCase()];
 if(override?.[bucket]!==undefined)return nonNegative(override[bucket],fallback);
 const setting=settings[bucket==='up_to_1gb'?'data_profit_up_to_1gb':bucket==='up_to_3gb'?'data_profit_up_to_3gb':bucket==='up_to_5gb'?'data_profit_up_to_5gb':bucket==='up_to_10gb'?'data_profit_up_to_10gb':'data_profit_over_10gb'];
 return nonNegative(setting,fallback);
}
export const educationProfitPerPin=(settings:PricingSettings={})=>nonNegative(settings.education_profit_per_pin,20);
export const globalMarkup=(settings:PricingSettings={})=>nonNegative(settings.markup,0);
