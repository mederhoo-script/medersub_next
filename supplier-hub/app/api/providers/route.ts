import { PROVIDERS } from "@/lib/providers/catalog";
export function GET(){return Response.json({count:PROVIDERS.length,providers:PROVIDERS.map(({id,name,kind,role,evidence,docsUrl,websiteUrl,note})=>({id,name,kind,role,evidence,docsUrl,websiteUrl,note}))},{headers:{"Cache-Control":"public, max-age=60, stale-while-revalidate=300"}});}
