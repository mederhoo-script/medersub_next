import { PROVIDERS, type ProviderStatus } from "./catalog";
function readEnv(name:string):string|undefined { const value=process.env[name]?.trim(); return value || undefined; }
export function getProviderRuntime(providerId:string) {
 const provider=PROVIDERS.find(item=>item.id===providerId); if(!provider) return null;
 const baseUrl=readEnv(provider.envPrefix+"_API_BASE_URL"); const apiKey=readEnv(provider.envPrefix+"_API_KEY"); const probePath=readEnv(provider.envPrefix+"_PROBE_PATH");
 let status:ProviderStatus="not_configured"; if(baseUrl&&!apiKey) status="credentials_missing"; else if(baseUrl&&apiKey&&!probePath) status="probe_not_configured"; else if(baseUrl&&apiKey&&probePath) status="ready_to_probe";
 let safeOrigin:string|null=null; try { const url=new URL(baseUrl||""); if(url.protocol==="https:"||url.hostname==="localhost") safeOrigin=url.origin; } catch {}
 return {provider,status,configured:Boolean(baseUrl&&apiKey&&safeOrigin),probeConfigured:Boolean(baseUrl&&apiKey&&probePath&&safeOrigin),baseUrl:safeOrigin,probePath:probePath||null,apiKeyPresent:Boolean(apiKey)};
}
export function getProviderStatuses(){return PROVIDERS.map(item=>getProviderRuntime(item.id)).filter(Boolean);}
