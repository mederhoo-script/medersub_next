import { getProviderRuntime } from "@/lib/providers/config";
import { isAuthorizedAdmin, unauthorized } from "@/lib/security/admin-auth";
export const dynamic="force-dynamic"; export const maxDuration=15;
type Context={params:Promise<{provider:string}>};
export async function POST(request:Request,context:Context){
 if(!isAuthorizedAdmin(request))return unauthorized();
 const {provider:providerId}=await context.params; const runtime=getProviderRuntime(providerId);
 if(!runtime)return Response.json({error:"provider_not_found"},{status:404});
 if(!runtime.configured||!runtime.baseUrl||!runtime.probePath)return Response.json({provider:providerId,status:"not_probeable",reason:"Configure the provider base URL, API key and a documented read-only probe path."},{status:409,headers:{"Cache-Control":"no-store"}});
 let target:URL;try{target=new URL(runtime.probePath,runtime.baseUrl);}catch{return Response.json({error:"invalid_probe_url"},{status:400});}
 if(target.origin!==runtime.baseUrl||(target.protocol!=="https:"&&target.hostname!=="localhost"))return Response.json({error:"probe_target_not_allowed"},{status:400});
 const apiKey=process.env[runtime.provider.envPrefix+"_API_KEY"];if(!apiKey)return Response.json({error:"credentials_missing"},{status:409});
 const started=Date.now();try{const upstream=await fetch(target,{method:"GET",headers:{Accept:"application/json",Authorization:"Bearer "+apiKey},cache:"no-store",signal:AbortSignal.timeout(10000)});return Response.json({provider:providerId,status:upstream.ok?"reachable":"upstream_error",httpStatus:upstream.status,latencyMs:Date.now()-started,checkedAt:new Date().toISOString()},{status:upstream.ok?200:502,headers:{"Cache-Control":"no-store"}});}catch{return Response.json({provider:providerId,status:"unreachable",latencyMs:Date.now()-started,checkedAt:new Date().toISOString()},{status:502,headers:{"Cache-Control":"no-store"}});}
}
