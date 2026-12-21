import { getProviderStatuses } from "@/lib/providers/config";
import { isAuthorizedAdmin, unauthorized } from "@/lib/security/admin-auth";
export const dynamic="force-dynamic";
export function GET(request:Request){if(!isAuthorizedAdmin(request))return unauthorized();const providers=getProviderStatuses();return Response.json({count:providers.length,configuredCount:providers.filter(item=>item?.configured).length,probeReadyCount:providers.filter(item=>item?.probeConfigured).length,providers},{headers:{"Cache-Control":"no-store"}});}
